const buttons = [...document.querySelectorAll('.filter')];
const cards = [...document.querySelectorAll('.tool-card')];
for (const button of buttons) {
  button.addEventListener('click', () => {
    const chosen = button.dataset.filter;
    for (const item of buttons) {
      const selected = item === button;
      item.classList.toggle('active', selected);
      item.setAttribute('aria-pressed', String(selected));
    }
    for (const card of cards) card.hidden = chosen !== 'all' && card.dataset.category !== chosen;
  });
}
document.querySelector('#year').textContent = String(new Date().getFullYear());
