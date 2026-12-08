import Controller from '../base_controller';

export default class extends Controller {
  connect() {
    super.connect();
    this.element.addEventListener('click', this.closeOnSamePageLink);
  }

  disconnect() {
    super.disconnect();
    this.element.removeEventListener('click', this.closeOnSamePageLink);
  }

  toggle() {
    this.element.classList.toggle('sidebar-open');
  }

  // a link to a comment on the page being shown is left to the browser and swaps no <body>
  // (which used to close the sidebar): close it here
  closeOnSamePageLink = (e) => {
    const link = e.target.closest && e.target.closest('a[href*="#"]');
    if (link && link.pathname === window.location.pathname && link.hash) {
      this.element.classList.remove('sidebar-open');
    }
  };
}
