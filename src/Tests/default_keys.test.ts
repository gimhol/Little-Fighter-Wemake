import { Defines } from '../LFW/defines/defines';

describe('默认键位', () => {
  it('get_default_keys 每次返回副本，改键不会污染默认值', () => {
    const a = Defines.get_default_keys('1');
    const b = Defines.get_default_keys('1');
    expect(a).not.toBe(b);
    a.U = 'x';
    expect(b.U).toBe('w');
    expect(Defines.get_default_keys('1').U).toBe('w');
  });

  it('1P / 2P 的默认键位与默认表一致', () => {
    expect(Defines.get_default_keys('1')).toEqual({ L: 'a', R: 'd', U: 'w', D: 's', a: 'j', j: 'k', d: 'l', s: ';', h: 'h' });
    expect(Defines.get_default_keys('2')).toEqual({
      L: 'arrowleft', R: 'arrowright', U: 'arrowup', D: 'arrowdown', a: '0', j: '.', d: 'enter', s: '1', h: '2',
    });
  });

  it('3P / 4P 默认是空键位，未知 id 退回通用默认表', () => {
    expect(Object.values(Defines.get_default_keys('3')).every(v => v === '')).toBe(true);
    expect(Object.values(Defines.get_default_keys('4')).every(v => v === '')).toBe(true);
    expect(Defines.get_default_keys('99')).toEqual(Defines.get_default_keys('_'));
  });

  it('get_empty_keys 返回全空键位副本', () => {
    const a = Defines.get_empty_keys();
    const b = Defines.get_empty_keys();
    expect(a).not.toBe(b);
    expect(Object.values(a).every(v => v === '')).toBe(true);
    a.U = 'x';
    expect(b.U).toBe('');
  });
});
