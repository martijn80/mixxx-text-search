// Tests for entering search text from a controller, see
// WSearchLineEdit::slotAppendCharacter() and friends.
#include "widget/wsearchlineedit.h"

#include <gtest/gtest.h>

#include <QLabel>
#include <QLineEdit>
#include <QSignalSpy>

#include "test/mixxxtest.h"

class WSearchLineEditTest : public MixxxTest {
  protected:
    void SetUp() override {
        m_pSearch = std::make_unique<WSearchLineEdit>(nullptr);
        m_pSearch->resize(300, 30);
        m_pSearch->slotRestoreSearch(QString());
        m_pSpy = std::make_unique<QSignalSpy>(m_pSearch.get(), &WSearchLineEdit::search);
    }

    QStringList searches() const {
        QStringList result;
        for (const auto& args : *m_pSpy) {
            result << args.at(0).toString();
        }
        return result;
    }

    QLabel* previewLabel() const {
        return m_pSearch->findChild<QLabel*>(QStringLiteral("SearchPreviewCharacter"));
    }

    std::unique_ptr<WSearchLineEdit> m_pSearch;
    std::unique_ptr<QSignalSpy> m_pSpy;
};

TEST_F(WSearchLineEditTest, AppendSearchesImmediately) {
    m_pSearch->slotAppendCharacter(QChar('N'));
    m_pSearch->slotAppendCharacter(QChar('O'));
    m_pSearch->slotAppendCharacter(QChar('I'));
    EXPECT_EQ(QStringLiteral("NOI"), m_pSearch->currentText());
    // No debouncing delay: one search per confirmed character
    EXPECT_EQ((QStringList{"N", "NO", "NOI"}), searches());
}

TEST_F(WSearchLineEditTest, AppendSameCharacterTwice) {
    m_pSearch->slotAppendCharacter(QChar('O'));
    m_pSearch->slotAppendCharacter(QChar('O'));
    EXPECT_EQ(QStringLiteral("OO"), m_pSearch->currentText());
}

TEST_F(WSearchLineEditTest, AppendSpace) {
    m_pSearch->slotAppendCharacter(QChar('A'));
    m_pSearch->slotAppendCharacter(QChar(' '));
    m_pSearch->slotAppendCharacter(QChar('B'));
    EXPECT_EQ(QStringLiteral("A B"), m_pSearch->currentText());
}

TEST_F(WSearchLineEditTest, AppendToExistingSearch) {
    m_pSearch->slotRestoreSearch(QStringLiteral("noi"));
    m_pSpy->clear();
    m_pSearch->slotAppendCharacter(QChar('S'));
    EXPECT_EQ(QStringLiteral("noiS"), m_pSearch->currentText());
    EXPECT_EQ((QStringList{"noiS"}), searches());
}

TEST_F(WSearchLineEditTest, RemoveLastCharacter) {
    m_pSearch->slotAppendCharacter(QChar('N'));
    m_pSearch->slotAppendCharacter(QChar('O'));
    m_pSearch->slotAppendCharacter(QChar('I'));
    m_pSpy->clear();
    m_pSearch->slotRemoveLastCharacter();
    EXPECT_EQ(QStringLiteral("NO"), m_pSearch->currentText());
    EXPECT_EQ((QStringList{"NO"}), searches());
    m_pSearch->slotRemoveLastCharacter();
    m_pSearch->slotRemoveLastCharacter();
    EXPECT_EQ(QString(), m_pSearch->currentText());
    m_pSpy->clear();
    // Nothing left to remove: no search
    m_pSearch->slotRemoveLastCharacter();
    EXPECT_TRUE(searches().isEmpty());
}

TEST_F(WSearchLineEditTest, IgnoreNonPrintable) {
    m_pSearch->slotAppendCharacter(QChar());
    m_pSearch->slotAppendCharacter(QChar('\n'));
    EXPECT_EQ(QString(), m_pSearch->currentText());
    EXPECT_TRUE(searches().isEmpty());
}

TEST_F(WSearchLineEditTest, DisabledSearchIgnoresInput) {
    m_pSearch->slotDisableSearch();
    const QString disabledText = m_pSearch->currentText();
    m_pSearch->slotAppendCharacter(QChar('A'));
    m_pSearch->slotRemoveLastCharacter();
    EXPECT_EQ(disabledText, m_pSearch->currentText());
    EXPECT_TRUE(searches().isEmpty());
}

TEST_F(WSearchLineEditTest, PreviewDoesNotChangeSearch) {
    QLabel* pLabel = previewLabel();
    ASSERT_NE(nullptr, pLabel);
    EXPECT_TRUE(pLabel->isHidden());

    m_pSearch->slotAppendCharacter(QChar('N'));
    m_pSpy->clear();
    m_pSearch->slotSetPreviewCharacter(QChar('O'));
    EXPECT_FALSE(pLabel->isHidden());
    EXPECT_EQ(QStringLiteral("O"), pLabel->text());
    EXPECT_EQ(QStringLiteral("N"), m_pSearch->currentText());
    EXPECT_TRUE(searches().isEmpty());

    // A space is shown as a visible symbol
    m_pSearch->slotSetPreviewCharacter(QChar(' '));
    EXPECT_EQ(QString(QChar(0x2423)), pLabel->text());

    // Hidden while search is disabled, back when enabled again
    m_pSearch->slotDisableSearch();
    EXPECT_TRUE(pLabel->isHidden());
    m_pSearch->slotRestoreSearch(QStringLiteral("N"));
    EXPECT_FALSE(pLabel->isHidden());

    m_pSearch->slotSetPreviewCharacter(QChar());
    EXPECT_TRUE(pLabel->isHidden());
}

TEST_F(WSearchLineEditTest, PreviewReplacesPlaceholder) {
    QLineEdit* pLineEdit = m_pSearch->findChild<QLineEdit*>();
    ASSERT_NE(nullptr, pLineEdit);
    const QString placeholder = pLineEdit->placeholderText();
    EXPECT_FALSE(placeholder.isEmpty());
    m_pSearch->slotSetPreviewCharacter(QChar('A'));
    EXPECT_TRUE(pLineEdit->placeholderText().isEmpty());
    m_pSearch->slotSetPreviewCharacter(QChar());
    EXPECT_EQ(placeholder, pLineEdit->placeholderText());
}

TEST_F(WSearchLineEditTest, PreviewFollowsText) {
    QLabel* pLabel = previewLabel();
    ASSERT_NE(nullptr, pLabel);
    m_pSearch->slotSetPreviewCharacter(QChar('X'));
    const int xEmpty = pLabel->x();
    m_pSearch->slotAppendCharacter(QChar('W'));
    m_pSearch->slotAppendCharacter(QChar('W'));
    EXPECT_GT(pLabel->x(), xEmpty);
}
