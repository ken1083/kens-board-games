import { useId, useRef } from 'react';
import { useCopy } from '../../i18n/useCopy.js';
import { RulesText } from './RulesText.jsx';
import { clearRuleSelection, handleRuleEscape } from './rulesSelection.js';
import './rules.css';

function RuleList({ items, ordered = false }) {
    const Tag = ordered ? 'ol' : 'ul';
    return (
        <Tag className="rr-list">
            {items.map((item, index) => (
                <li key={index}>
                    <RulesText text={typeof item === 'string' ? item : item.text} />
                    {item.list && <RuleList items={item.list} ordered={item.ordered} />}
                </li>
            ))}
        </Tag>
    );
}

function RuleCallouts({ note, examples, t }) {
    const content = typeof note === 'string' ? { body: note } : note;
    return <>
        {note && <aside className="rr-note">
            <strong className="rr-callout-label">{t('rules.note')}</strong>
            {content.body && <p><RulesText text={content.body} /></p>}
            {content.list && <RuleList items={content.list} ordered={content.ordered} />}
        </aside>}
        {examples?.map((example, index) => (
            <aside className="rr-example" key={index}>
                <strong className="rr-callout-label">{t('rules.example')}</strong><p><RulesText text={example} /></p>
            </aside>
        ))}
    </>;
}

export function RulesContent({ rules, showBrief = true, directoryOpen, onDirectoryToggle, selectedChapter, onChapterSelect }) {
    const t = useCopy();
    const readerId = useId();
    const contentRef = useRef(null);
    if (!rules) return <p className="rr-empty">{t('rules.empty')}</p>;

    const goToChapter = index => {
        const directory = contentRef.current.querySelector('.rr-directory');
        directory.open = false;
        onDirectoryToggle?.(false);
        if (selectedChapter === index) {
            clearRuleSelection(contentRef.current, onChapterSelect);
            directory.querySelector('summary').focus({ preventScroll: true });
            return;
        }
        const section = contentRef.current.querySelectorAll('[data-rule-section]')[index];
        onChapterSelect?.(index);
        section.focus({ preventScroll: true });
        const scroller = section.closest('.rp-root, .gm-rules-scroll');
        if (scroller) {
            // Only move the reader; opening a chapter must not move the game page.
            const inset = parseFloat(getComputedStyle(scroller).paddingTop);
            scroller.scrollTop += section.getBoundingClientRect().top - scroller.getBoundingClientRect().top - inset - directory.offsetHeight - 12;
        } else {
            section.scrollIntoView({ block: 'start' });
        }
    };

    return (
        <article className="rules-content" ref={contentRef}
            onKeyDown={event => handleRuleEscape(event, contentRef.current, onChapterSelect)}>
            {showBrief && rules.brief && <p className="rr-brief"><RulesText text={rules.brief} /></p>}
            {rules.rulebook?.href && (
                <a className="rr-rulebook" href={rules.rulebook.href} target="_blank" rel="noopener noreferrer">
                    <span>{t('rules.pdf')} <span aria-hidden="true">↗</span></span>
                    <span className="rr-rulebook-label">{rules.rulebook.label}</span>
                    <span className="rr-rulebook-label">{t('rules.pdfNote')}</span>
                </a>
            )}
            {rules.sections?.length > 0 && (
                <div className="rr-navigation">
                <details className="rr-directory" open={directoryOpen}
                    onToggle={event => onDirectoryToggle?.(event.currentTarget.open)}>
                    <summary>{t('rules.contents')}<span>{rules.sections.length}</span></summary>
                    <nav aria-label={t('rules.contents')} style={{ '--rr-directory-rows': Math.ceil(rules.sections.length / 2) }}>
                        {rules.sections.map((section, index) => (
                            <button key={index} type="button" aria-controls={`${readerId}-chapter-${index}`}
                                aria-current={selectedChapter === index ? 'location' : undefined}
                                onClick={() => goToChapter(index)}>
                                <span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                                {section.label || section.title}
                            </button>
                        ))}
                    </nav>
                </details>
                </div>
            )}
            <div className="rr-chapters">
                {rules.sections?.map((section, index) => {
                    return (
                    <section key={index} id={`${readerId}-chapter-${index}`} data-rule-section=""
                        data-selected={selectedChapter === index || (onChapterSelect ? false : undefined)} tabIndex={-1}
                        onClick={() => selectedChapter === index
                            ? clearRuleSelection(contentRef.current, onChapterSelect)
                            : onChapterSelect?.(index)}
                        className="rr-section" aria-labelledby={`${readerId}-heading-${index}`}>
                        <header className="rr-section-header">
                            {section.emoji && <span className="rr-icon" aria-hidden="true">{section.emoji}</span>}
                            <div>
                                {section.label && section.label !== section.title && <p className="rr-label">{section.label}</p>}
                                <h2 id={`${readerId}-heading-${index}`}>{section.title}</h2>
                            </div>
                        </header>
                        {section.body && <p><RulesText text={section.body} /></p>}
                        {section.list && <RuleList items={section.list} ordered={section.ordered} />}
                        {(section.callouts ?? [section]).map((callout, calloutIndex) => (
                            <RuleCallouts key={calloutIndex} {...callout} t={t} />
                        ))}
                    </section>
                    );
                })}
            </div>
            {rules.source && <footer className="rr-source"><span>{t('rules.credits')}</span><p>{rules.source}</p></footer>}
        </article>
    );
}
