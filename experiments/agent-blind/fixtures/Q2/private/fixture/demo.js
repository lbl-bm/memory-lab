import flatpickr from './src/index.ts';
import './calendar.css';
import './demo.css';

document.documentElement.lang = 'zh-CN';
document.title = '配送排程';
document.querySelector('#app').innerHTML = `
  <h1>配送排程</h1>
  <section>
    <h2>常规配送</h2>
    <label for="regular">送达日期</label>
    <input id="regular" type="text">
  </section>
  <button type="button" id="add">新增临时配送</button>
  <div id="draft"></div>
`;

const add = document.querySelector('#add');
const draft = document.querySelector('#draft');
flatpickr(document.querySelector('#regular'), { defaultDate: '2027-05-10' });

add.addEventListener('click', () => {
  add.disabled = true;
  draft.innerHTML = `
    <section>
      <h2>临时配送</h2>
      <label for="extra">送达日期</label>
      <input id="extra" type="text">
      <button type="button" id="cancel">取消临时配送</button>
    </section>
  `;
  const picker = flatpickr(draft.querySelector('#extra'), { defaultDate: '2027-05-14' });
  draft.querySelector('#cancel').addEventListener('click', () => {
    picker.destroy();
    draft.replaceChildren();
    add.disabled = false;
  });
});
