import { h, highlight } from '../dom';
import { formatDate } from '../dates';
import { debounce } from 'es-toolkit';
import Controller from '../base_controller';
import { fetchJSON } from '../http-get';

const Results = function ({ results }) {
  return (
    <div className="page-search-list">
      {results.map((result) => (
        <a
          href={new URL(result.url).pathname}
          className="page-search-list-item py-3 px-3"
          key={result.url}
        >
          {result.image && (
            <div className="podcast-cover">
              <div className="cover-image" style={{ backgroundImage: `url('${result.image}')` }} />
            </div>
          )}
          <h4 className="m-0">{result.title}</h4>
          <div className="small text-muted">{formatDate(new Date(result.date))}</div>
          <div className="small">{result.show_notes}</div>
        </a>
      ))}
    </div>
  );
};

export default class extends Controller {
  static targets = ['result', 'backdrop', 'scroll'];

  searchQuery;

  toggle() {
    this.element.classList.toggle('search-open');
  }

  initialize() {
    super.initialize();
    document.addEventListener('nav:before-cache', () => {
      this.element.classList.remove('search-open');
    });
  }

  closeFromBackdrop(e) {
    if (e.target === this.backdropTarget) {
      this.element.classList.remove('search-open');
    }
  }

  closeOnEscape(e) {
    let isEscape = false;
    if ('key' in e) {
      isEscape = e.key === 'Escape' || e.key === 'Esc';
    } else {
      isEscape = e.keyCode === 27;
    }
    if (isEscape) {
      this.toggle();
    }
  }

  destroy() {
    this.resultTarget.textContent = ''; // not replaceChildren(): needs Chrome 86 / Firefox 78
  }

  makeSearchRequest = debounce(async (query) => {
    if (this.searchQuery !== query) return;
    const data = await fetchJSON(
      `https://radio-t.com/site-api/search?q=${encodeURIComponent(query)}`
    );
    if (this.searchQuery !== query) return;
    this.destroy();
    this.scrollTarget.scrollTo(0, 0);
    this.resultTarget.append(<Results results={data} />);
    highlight(this.resultTarget, query);
    this.dispatchEvent(
      document,
      new CustomEvent('quicklink', { detail: { el: this.resultTarget } })
    );
  }, 300);

  async search(e) {
    this.searchQuery = e.target.value.trim();
    this.destroy();
    if (this.searchQuery) this.makeSearchRequest(this.searchQuery);
  }
}
