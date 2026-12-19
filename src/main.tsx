import { render } from 'preact';
import { App } from './app';
import { requestPersistence } from './storage';
import './styles.css';

requestPersistence();
render(<App />, document.getElementById('app')!);
