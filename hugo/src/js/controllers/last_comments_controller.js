import Controller from '../base_controller';
import renderLastComments from '../components/LastComments';

export default class extends Controller {
  initialize() {
    super.initialize();
    renderLastComments(this.element);
  }
}
