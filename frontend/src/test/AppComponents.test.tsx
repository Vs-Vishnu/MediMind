import React from 'react';
import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { store } from '../store';
import { StatusBadge, InputField, PrimaryButton } from '../components/ui/Primitives';
import { AIChatBubble } from '../components/domain/DomainCards';

describe('MediMind UI Accessibility & Component Tests', () => {
  it('renders StatusBadge with non-color-only icon and text label', () => {
    render(<StatusBadge status="attention" label="Attention Required" />);
    expect(screen.getByText('Attention Required')).toBeInTheDocument();
  });

  it('renders InputField with accessible label and error alert', () => {
    render(<InputField label="Email Address" error="Valid email required" />);
    const input = screen.getByLabelText('Email Address');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Valid email required');
  });

  it('renders PrimaryButton and AIChatBubble with citations', () => {
    render(
      <Provider store={store}>
        <PrimaryButton>Confirm Booking</PrimaryButton>
        <AIChatBubble
          message={{
            _id: 'm1',
            sender: 'assistant',
            agentName: 'medical_knowledge_rag',
            content: 'Educational summary text.',
            citations: [{ title: 'WHO Guide', section: 'Sec 2.1', source: 'WHO', score: 0.9 }],
          }}
        />
      </Provider>
    );
    expect(screen.getByRole('button', { name: 'Confirm Booking' })).toBeInTheDocument();
    expect(screen.getByText(/WHO Guide/)).toBeInTheDocument();
  });
});

