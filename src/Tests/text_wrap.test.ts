import { wrap_text } from '../LFW/utils/text/wrap_text';

const measure = (s: string) => Array.from(s).length * 10;

describe('wrap_text', () => {
  test('英文按空格断行', () => {
    expect(wrap_text('aaa bbb ccc', 70, measure)).toEqual(['aaa', 'bbb ccc']);
  });

  test('中文按字符断行', () => {
    expect(wrap_text('中文换行测试', 30, measure)).toEqual(['中文换', '行测试']);
  });

  test('超长单词按字符断行', () => {
    expect(wrap_text('abcdefghij', 30, measure)).toEqual(['abc', 'def', 'ghi', 'j']);
  });

  test('空文本与非法宽度', () => {
    expect(wrap_text('', 100, measure)).toEqual(['']);
    expect(wrap_text('abc', 0, measure)).toEqual(['abc']);
  });
});
