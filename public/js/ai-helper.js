const AI_LOADING_MESSAGES = {
  explain_calculator: 'Analyzing your numbers...',
  summarize_text: 'Summarizing text...',
  clean_text: 'Cleaning and formatting text...',
};

function shouldOmitCalculatorLine(line) {
  const separator = line.indexOf(':');
  if (separator < 0) return false;

  const value = line.slice(separator + 1).trim();
  if (!value || /^(?:not set|not provided|not applicable|none|n\/a|—|-)$/.test(value.toLowerCase())) {
    return true;
  }

  const numericValue = value
    .replace(/^(?:INR\s*|₹\s*)/i, '')
    .replace(/,/g, '')
    .trim();
  return /^[-+]?0(?:\.0+)?(?:\s*(?:%|x|years?|months?))?$/i.test(numericValue);
}

function formatCompactInr(content) {
  return content.replace(/(?:\bINR\s*|₹\s*)(-?\d[\d,]*(?:\.\d+)?)/gi, (match, rawAmount) => {
    const amount = Number(rawAmount.replace(/,/g, ''));
    if (!Number.isFinite(amount)) return match;

    const exactAmount = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(amount);
    const absoluteAmount = Math.abs(amount);
    if (absoluteAmount < 100000) return `₹${exactAmount}`;

    const unit = absoluteAmount >= 10000000 ? 'Cr' : 'L';
    const divisor = unit === 'Cr' ? 10000000 : 100000;
    const compactAmount = (absoluteAmount / divisor).toFixed(2).replace(/\.?0+$/, '');
    return `${amount < 0 ? '-' : ''}₹${compactAmount}${unit} (₹${exactAmount})`;
  });
}

function compactCalculatorContent(content) {
  if (typeof content !== 'string') return content;
  return content
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !shouldOmitCalculatorLine(line))
    .map(formatCompactInr)
    .join(' | ');
}

function escapeAiHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character]));
}

function formatAiLine(escapedLine) {
  return escapedLine.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

function renderAiResponse(outputEl, responseText) {
  const escapedText = escapeAiHtml(responseText);
  const fragment = document.createDocumentFragment();
  let list = null;

  escapedText.split(/\r?\n/).forEach(line => {
    const trimmed = line.trim();
    const bullet = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (bullet) {
      if (!list) {
        list = document.createElement('ul');
        list.className = 'ai-bullet-list';
        fragment.append(list);
      }
      const item = document.createElement('li');
      item.innerHTML = formatAiLine(bullet[1]);
      list.append(item);
      return;
    }

    list = null;
    if (!trimmed) return;
    const paragraph = document.createElement('p');
    const heading = trimmed.match(/^#{1,6}\s+(.+)$/);
    paragraph.innerHTML = heading
      ? `<strong>${formatAiLine(heading[1])}</strong>`
      : formatAiLine(trimmed);
    fragment.append(paragraph);
  });

  outputEl.replaceChildren(fragment);
}

function showAiMessage(outputEl, message, className = 'ai-error') {
  const paragraph = document.createElement('p');
  paragraph.className = className;
  paragraph.textContent = message;
  outputEl.replaceChildren(paragraph);
  outputEl.hidden = false;
}

async function requestAiAssist({ task, content, buttonEl, outputEl }) {
  const labelEl = buttonEl.querySelector('[data-ai-label]');
  const originalLabel = labelEl ? labelEl.textContent : buttonEl.textContent;
  const details = outputEl.closest('details');
  const loadingLabel = AI_LOADING_MESSAGES[task] || 'Working on your request...';
  const requestContent = task === 'explain_calculator'
    ? compactCalculatorContent(content)
    : content;

  buttonEl.disabled = true;
  buttonEl.classList.add('loading');
  buttonEl.setAttribute('aria-busy', 'true');
  if (labelEl) labelEl.textContent = loadingLabel;
  if (details) details.open = true;
  showAiMessage(outputEl, loadingLabel, 'ai-loading');

  try {
    const response = await fetch('/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, content: requestContent }),
    });
    let payload = {};
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }

    if (response.status === 429) {
      showAiMessage(outputEl, 'You have reached the AI helper request limit. Please wait a few minutes and try again.');
      return;
    }
    if (response.status === 400) {
      showAiMessage(outputEl, payload.error || 'Please check the information and try again.');
      return;
    }
    if (response.status >= 500) {
      showAiMessage(outputEl, 'The AI helper is temporarily unavailable. Please try again shortly.');
      return;
    }
    if (!response.ok) {
      showAiMessage(outputEl, 'The AI helper could not complete this request. Please try again.');
      return;
    }
    if (typeof payload.result !== 'string' || !payload.result.trim()) {
      showAiMessage(outputEl, 'The AI helper returned an empty response. Please try again.');
      return;
    }

    renderAiResponse(outputEl, payload.result);
    outputEl.hidden = false;
  } catch {
    showAiMessage(outputEl, 'Could not reach the AI helper. Check your connection and try again.');
  } finally {
    buttonEl.disabled = false;
    buttonEl.classList.remove('loading');
    buttonEl.removeAttribute('aria-busy');
    if (labelEl) labelEl.textContent = originalLabel;
  }
}

function resetAiAssist(outputEl, detailsEl) {
  outputEl.replaceChildren();
  outputEl.hidden = true;
  if (detailsEl) detailsEl.open = false;
}
