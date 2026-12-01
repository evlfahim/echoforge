import './style.css'
import { EchoForgeUI } from './ui/app'

const app = document.querySelector<HTMLDivElement>('#app')
if (app) {
  const ui = new EchoForgeUI(app)
  window.addEventListener('beforeunload', () => ui.destroy())
}
