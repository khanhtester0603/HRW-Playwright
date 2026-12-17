const { sanitize } = require('../scripts/bug-bot/sanitize');

function checklist(...steps) {
  return steps.map(description => ({ type: 'checklist-step', description }));
}

function bugAnnotations(fields) {
  return ['case', 'expected', 'severity', 'data']
    .filter(type => fields[type])
    .map(type => ({ type, description: sanitize(fields[type]) }));
}

module.exports = { checklist, bugAnnotations };
