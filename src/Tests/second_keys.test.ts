import { PlayerInfo } from '../LFW/PlayerInfo';
import { GK } from '../LFW/defines/GameKey';

describe('PlayerInfo 第二按键', () => {
  it('默认第二按键为空，且不影响主按键', async () => {
    const player = new PlayerInfo('1');
    await player.loaded.catch(() => false);
    expect(Object.values(player.second_keys).every(v => v === '')).toBe(true);
    expect(player.keys[GK.a]).toBe('j');

    player.set_second_key(GK.a, 'F', true);
    expect(player.get_second_key(GK.a)).toBe('f');
    expect(player.keys[GK.a]).toBe('j');
  });

  it('set_second_key 触发 on_second_key_changed，重复设置不再触发', async () => {
    const player = new PlayerInfo('2');
    await player.loaded.catch(() => false);
    const calls: [string, string, string][] = [];
    player.callbacks.add({
      on_second_key_changed: (key, value, prev) => calls.push([key, value, prev]),
    });

    player.set_second_key(GK.j, 'Space', true);
    player.set_second_key(GK.j, 'space', true);
    expect(calls).toEqual([[GK.j, 'space', '']]);
  });

  it('matches_key 同时匹配主按键与第二按键', async () => {
    const player = new PlayerInfo('1');
    await player.loaded.catch(() => false);
    player.set_second_key(GK.a, 'f', true);
    expect(player.matches_key(GK.a, 'j')).toBe(true);
    expect(player.matches_key(GK.a, 'f')).toBe(true);
    expect(player.matches_key(GK.a, 'x')).toBe(false);
    expect(player.matches_key(GK.a, '')).toBe(false);
  });

  it('第二按键允许置空', async () => {
    const player = new PlayerInfo('1');
    await player.loaded.catch(() => false);
    player.set_second_key(GK.a, 'f', true);
    expect(player.get_second_key(GK.a)).toBe('f');
    player.set_second_key(GK.a, '', true);
    expect(player.get_second_key(GK.a)).toBe('');
  });

  it('同一 GameKey 的主键与第二键聚合为一次按下/抬起', async () => {
    const player = new PlayerInfo('1');
    await player.loaded.catch(() => false);
    player.set_second_key(GK.a, 'f', true);

    expect(player.press_key(GK.a, 'j')).toBe(true);
    expect(player.press_key(GK.a, 'f')).toBe(false);
    expect(player.release_key(GK.a, 'j')).toBe(false);
    expect(player.release_key(GK.a, 'f')).toBe(true);
    expect(player.release_key(GK.a, 'f')).toBe(false);
  });

  it('同一物理键重复按下不会重复触发', async () => {
    const player = new PlayerInfo('1');
    await player.loaded.catch(() => false);
    player.set_second_key(GK.a, 'f', true);

    expect(player.press_key(GK.a, 'j')).toBe(true);
    expect(player.press_key(GK.a, 'j')).toBe(false);
    expect(player.release_key(GK.a, 'j')).toBe(true);
    expect(player.release_key(GK.a, 'j')).toBe(false);
  });

  it('reset_keys 同时清空主按键与第二按键', async () => {
    const player = new PlayerInfo('1');
    await player.loaded.catch(() => false);
    player.set_key(GK.a, 'x', true);
    player.set_second_key(GK.a, 'y', true);
    expect(player.reset_keys(true)).toBe(true);
    expect(player.keys[GK.a]).toBe('j');
    expect(player.get_second_key(GK.a)).toBe('');
  });
});
