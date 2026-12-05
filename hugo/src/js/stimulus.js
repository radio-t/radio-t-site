import { Application } from 'stimulus';

const application = Application.start();

// same identifiers as stimulus/webpack-helpers: ./foo_bar_controller.js -> "foo-bar"
const modules = import.meta.glob('./controllers/**/*_controller.{js,jsx}', { eager: true });
application.load(
  Object.entries(modules).map(([path, module]) => ({
    identifier: path
      .replace(/^\.\/controllers\/(.+)_controller\.jsx?$/, '$1')
      .replace(/_/g, '-')
      .replace(/\//g, '--'),
    controllerConstructor: module.default,
  }))
);
