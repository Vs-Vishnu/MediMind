import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Provider } from 'react-redux';

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost',
});
(globalThis as unknown as { document: Document }).document = dom.window.document;
(globalThis as unknown as { window: Window }).window = dom.window as unknown as Window;
(globalThis as unknown as { localStorage: Storage }).localStorage = dom.window.localStorage;

const { store } = await import('../store');
const { setLanguage, setTextScale, setTheme } = await import('../store/uiSlice');
const { translations } = await import('../features/i18n/translations');
const { StatusBadge, InputField, PrimaryButton } = await import('../components/ui/Primitives');
const { AIChatBubble } = await import('../components/domain/DomainCards');

describe('MediMind Frontend Components, Store & i18n Suite', () => {
  it('supports English and Tamil translations cleanly', () => {
    assert.equal(translations.en.heroHeadline, 'Healthcare Intelligence. Human-Centered Care.');
    assert.ok(translations.ta.heroHeadline.length > 5);
    assert.ok(translations.ta.emergencyBanner.includes('108'));
  });

  it('updates theme, text scale, and language in Redux UI slice', () => {
    store.dispatch(setTheme('high-contrast'));
    store.dispatch(setTextScale('xlarge'));
    store.dispatch(setLanguage('ta'));
    const ui = store.getState().ui;
    assert.equal(ui.theme, 'high-contrast');
    assert.equal(ui.textScale, 'xlarge');
    assert.equal(ui.language, 'ta');
    store.dispatch(setTheme('light'));
    store.dispatch(setTextScale('normal'));
    store.dispatch(setLanguage('en'));
  });

  it('renders accessible StatusBadge, InputField error alert, and AIChatBubble citations', () => {
    const html = renderToStaticMarkup(
      React.createElement(
        Provider,
        { store, children: null },
        React.createElement(StatusBadge, { status: 'attention', label: 'Attention Required' }),
        React.createElement(InputField, { label: 'Email Address', error: 'Valid email required' }),
        React.createElement(PrimaryButton, null, 'Confirm Booking'),
        React.createElement(AIChatBubble, {
          message: {
            _id: 'm1',
            sender: 'assistant',
            agentName: 'medical_knowledge_rag',
            content: 'Grounded clinical guidance.',
            citations: [{ title: 'WHO Guide', section: 'Sec 2.1', source: 'WHO', score: 0.9 }],
          },
        })
      )
    );
    assert.ok(html.includes('Attention Required'));
    assert.ok(html.includes('aria-invalid="true"'));
    assert.ok(html.includes('role="alert"'));
    assert.ok(html.includes('WHO Guide'));
  });
});
