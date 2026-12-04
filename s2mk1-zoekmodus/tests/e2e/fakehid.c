// Fake hidapi for end-to-end tests without hardware.
//
// LD_PRELOAD this library into Mixxx. It replaces the hidapi functions Mixxx
// uses and presents exactly one device that looks like a Traktor Kontrol S2
// MK1 (USB ID taken from FAKEHID_PID, default 0x1100).
//
// - Input reports are read from the named pipe FAKEHID_FIFO, one report per
//   line as hex bytes including the report ID, e.g. "01 00 00 ...".
// - Feature reports 0xD0..0xD4 return plausible calibration data.
// - Output reports written by the mapping (LEDs) are appended as hex lines to
//   FAKEHID_OUT if set.
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <hidapi/hidapi.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>
#include <wchar.h>

struct hid_device_ {
    int fifo;
    char buf[8192];
    size_t len;
    int nonblocking;
};

static struct hid_device_ g_dev;
static int g_open = 0;

static unsigned short pid(void) {
    const char* p = getenv("FAKEHID_PID");
    return p ? (unsigned short)strtoul(p, NULL, 0) : 0x1100;
}

int hid_init(void) { return 0; }
int hid_exit(void) { return 0; }

struct hid_device_info* hid_enumerate(unsigned short vendor_id, unsigned short product_id) {
    (void)vendor_id;
    (void)product_id;
    struct hid_device_info* info = calloc(1, sizeof(*info));
    info->path = strdup("fakehid-s2mk1");
    info->vendor_id = 0x17cc;
    info->product_id = pid();
    info->serial_number = wcsdup(L"FAKE0001");
    info->release_number = 0x0100;
    info->manufacturer_string = wcsdup(L"Native Instruments");
    info->product_string = wcsdup(L"Traktor Kontrol S2");
    info->usage_page = 0xFF01;
    info->usage = 0x01;
    info->interface_number = 0;
    info->next = NULL;
    return info;
}

void hid_free_enumeration(struct hid_device_info* devs) {
    while (devs) {
        struct hid_device_info* next = devs->next;
        free(devs->path);
        free(devs->serial_number);
        free(devs->manufacturer_string);
        free(devs->product_string);
        free(devs);
        devs = next;
    }
}

static hid_device* open_dev(void) {
    const char* fifo = getenv("FAKEHID_FIFO");
    if (!fifo) {
        fprintf(stderr, "fakehid: FAKEHID_FIFO not set\n");
        return NULL;
    }
    // O_RDWR keeps the pipe open even when no writer is connected.
    g_dev.fifo = open(fifo, O_RDWR | O_NONBLOCK);
    if (g_dev.fifo < 0) {
        perror("fakehid: open fifo");
        return NULL;
    }
    g_dev.len = 0;
    g_open = 1;
    fprintf(stderr, "fakehid: device opened (17cc:%04x)\n", pid());
    return &g_dev;
}

hid_device* hid_open_path(const char* path) {
    (void)path;
    return open_dev();
}

hid_device* hid_open(unsigned short vendor_id, unsigned short product_id, const wchar_t* serial) {
    (void)vendor_id;
    (void)product_id;
    (void)serial;
    return open_dev();
}

void hid_close(hid_device* dev) {
    if (dev && g_open) {
        close(dev->fifo);
        g_open = 0;
    }
}

int hid_set_nonblocking(hid_device* dev, int nonblock) {
    dev->nonblocking = nonblock;
    return 0;
}

static int hexval(char c) {
    if (c >= '0' && c <= '9') return c - '0';
    if (c >= 'a' && c <= 'f') return c - 'a' + 10;
    if (c >= 'A' && c <= 'F') return c - 'A' + 10;
    return -1;
}

int hid_read_timeout(hid_device* dev, unsigned char* data, size_t length, int ms) {
    for (int waited = 0;; waited++) {
        char* nl = memchr(dev->buf, '\n', dev->len);
        if (nl) {
            size_t n = 0;
            for (char* p = dev->buf; p < nl && n < length;) {
                int hi = hexval(p[0]);
                int lo = (p + 1 < nl) ? hexval(p[1]) : -1;
                if (hi >= 0 && lo >= 0) {
                    data[n++] = (unsigned char)(hi * 16 + lo);
                    p += 2;
                } else {
                    p++;
                }
            }
            size_t consumed = (size_t)(nl - dev->buf) + 1;
            memmove(dev->buf, dev->buf + consumed, dev->len - consumed);
            dev->len -= consumed;
            return (int)n;
        }
        ssize_t r = read(dev->fifo, dev->buf + dev->len, sizeof(dev->buf) - dev->len - 1);
        if (r > 0) {
            dev->len += (size_t)r;
            continue;
        }
        if (ms == 0 || (ms > 0 && waited >= ms)) {
            return 0;
        }
        usleep(1000);
    }
}

int hid_read(hid_device* dev, unsigned char* data, size_t length) {
    return hid_read_timeout(dev, data, length, dev->nonblocking ? 0 : -1);
}

static void log_out(const char* kind, const unsigned char* data, size_t length) {
    const char* path = getenv("FAKEHID_OUT");
    if (!path) return;
    FILE* f = fopen(path, "a");
    if (!f) return;
    fprintf(f, "%s", kind);
    for (size_t i = 0; i < length; i++) fprintf(f, " %02x", data[i]);
    fprintf(f, "\n");
    fclose(f);
}

int hid_write(hid_device* dev, const unsigned char* data, size_t length) {
    (void)dev;
    log_out("out", data, length);
    return (int)length;
}

int hid_send_feature_report(hid_device* dev, const unsigned char* data, size_t length) {
    (void)dev;
    log_out("feature", data, length);
    return (int)length;
}

static void le16(unsigned char* p, int v) { p[0] = v & 0xFF; p[1] = (v >> 8) & 0xFF; }
static void be16(unsigned char* p, int v) { p[0] = (v >> 8) & 0xFF; p[1] = v & 0xFF; }

int hid_get_feature_report(hid_device* dev, unsigned char* data, size_t length) {
    (void)dev;
    unsigned char id = data[0];
    unsigned char payload[0x60];
    memset(payload, 0, sizeof(payload));
    // payload index == index used by the mapping (report ID stripped by Mixxx)
    if (id == 0xD0) {
        memset(payload, 0xFF, 32);
        for (int i = 0x0C; i <= 0x14; i += 4) { le16(payload + i, 16); le16(payload + i + 2, 4080); }
    } else if (id >= 0xD1 && id <= 0xD3) {
        unsigned char knobs[0x60];
        for (int i = 0; i + 6 <= 0x60; i += 6) {
            le16(knobs + i, 16); le16(knobs + i + 2, 2048); le16(knobs + i + 4, 4080);
        }
        memcpy(payload, knobs + (id - 0xD1) * 0x20, 0x20);
    } else if (id == 0xD4) {
        memset(payload, 0xFF, 32);
        be16(payload, 3000); be16(payload + 2, 3200); be16(payload + 4, 3000); be16(payload + 6, 3200);
    } else {
        return -1;
    }
    size_t n = 33 < length ? 33 : length;
    data[0] = id;
    memcpy(data + 1, payload, n - 1);
    return (int)n;
}

int hid_get_input_report(hid_device* dev, unsigned char* data, size_t length) {
    (void)dev;
    unsigned char id = data[0];
    size_t n = (id == 0x01 ? 32 : 0x34);
    if (n > length) n = length;
    memset(data, 0, n);
    data[0] = id;
    return (int)n;
}

const wchar_t* hid_error(hid_device* dev) {
    (void)dev;
    return L"fakehid: no error";
}

int hid_get_manufacturer_string(hid_device* d, wchar_t* s, size_t n) { (void)d; wcsncpy(s, L"Native Instruments", n); return 0; }
int hid_get_product_string(hid_device* d, wchar_t* s, size_t n) { (void)d; wcsncpy(s, L"Traktor Kontrol S2", n); return 0; }
int hid_get_serial_number_string(hid_device* d, wchar_t* s, size_t n) { (void)d; wcsncpy(s, L"FAKE0001", n); return 0; }
