// The one place the Chrome Web Store address lives. Every "Add to Chrome" button on the site reads it.
// Leave it empty ('') and the buttons say "Coming soon to the Chrome Web Store" and link to the repository instead.
const STORE_URL = 'https://chromewebstore.google.com/detail/caofefafnhgpggnflhkajdfkcbjjigec';

const REPO_URL = 'https://github.com/png261/shotlift';
for (const link of document.querySelectorAll('[data-store-link]')) {
  link.href = STORE_URL || REPO_URL;
  if (STORE_URL) link.rel = 'noopener';
  const label = link.querySelector('[data-store-label]');
  if (label) label.textContent = STORE_URL ? 'Add to Chrome' : 'Coming soon to the Chrome Web Store';
}
