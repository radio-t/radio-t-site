import Controller from '../base_controller';

export default class extends Controller {
  get theme() {
    return window.RADIOT_THEME === 'dark' ? 'dark' : 'light';
  }
  initialize() {
    super.initialize();
    window.remark_config.url = `https://radio-t.com${location.pathname}`;
    window.remark_config.theme = this.theme;
    // on the first page the embed script mounts the widget itself once it loads; after an in-place
    // navigation it is already loaded and the widget is mounted again for the new page
    if (window.REMARK42?.createInstance) {
      window.REMARK42.destroy?.();
      window.REMARK42.createInstance(window.remark_config);
    }
    this.changeTheme = this.changeTheme.bind(this);
  }

  connect() {
    super.connect();
    document.addEventListener('theme:change', this.changeTheme);
  }

  disconnect() {
    super.disconnect();
    document.removeEventListener('theme:change', this.changeTheme);
  }

  // the embed script may still be loading, or may have failed to: the theme in remark_config is
  // what it mounts with
  changeTheme() {
    window.remark_config.theme = this.theme;
    window.REMARK42?.changeTheme?.(this.theme);
  }
}
