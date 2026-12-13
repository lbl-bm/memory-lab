import { buffer as courier } from './store'
export class Card {
  title = 'one'
  finish() {
    const other = this
    courier(other)
  }
}
