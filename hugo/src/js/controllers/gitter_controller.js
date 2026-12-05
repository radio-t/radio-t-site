import Controller from '../base_controller';
import { loadScript } from '../utils';

export default class extends Controller {
  initialize() {
    super.initialize();
    ((window.gitter = {}).chat = {}).options = {
      room: 'radio-t/chat',
      // activationElement: this.element,
      // targetElement: '.gitter-sidecar-container',
    };
    loadScript('https://sidecar.gitter.im/dist/sidecar.v1.js');
  }
}
