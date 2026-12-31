import { make_fighter_data } from '@/LFW/dat_translator/make_fighter_data';
import { make_fighter_special } from '@/LFW/dat_translator/make_fighter_special';
import { hit_next_frame_super_punch } from '@/LFW/dat_translator/hit_next_frame';
import { BaseController } from '@/LFW/controller/BaseController';
import { AGK, DatTypeEnum, GK, OID, type IFrameInfo } from '@/LFW/defines';
import type { Entity } from '@/LFW/entity/Entity';

function make_frame(
  id: string,
  name: string,
  state: number,
  extra: Partial<IFrameInfo> = {},
): IFrameInfo {
  return {
    id,
    name,
    state,
    wait: 1,
    next: { id: '0' },
    width: 79,
    height: 79,
    centerx: 39,
    centery: 79,
    uid: -1,
    ...extra,
  };
}

function make_fighter(id: string) {
  return make_fighter_data({
    index: { id, type: DatTypeEnum.Fighter, file: `${id}.dat` },
    base: { name: id, files: {} },
    text: '',
    frames: {
      '0': make_frame('0', 'standing', 0),
      '3': make_frame('3', 'standing', 0),
      '5': make_frame('5', 'walking', 1),
      '6': make_frame('6', 'walking', 1),
      '9': make_frame('9', 'running', 2),
      '12': make_frame('12', 'heavy_obj_walk', 1),
      '210': make_frame('210', 'jump', 4),
      '220': make_frame('220', 'injured', 11, { hit_h: '60' } as never),
      '70': make_frame('70', 'super_punch', 3),
    },
    data: undefined,
  });
}

describe('重击键', () => {
  it('是独立的游戏按键，并参与按键判定与提示', () => {
    expect(GK.h).toBe('h');
    expect(AGK).toContain(GK.h);
  });

  it('重击键使用的 super_punch 不带 RequireSuperPunch 条件', () => {
    const [heavy] = hit_next_frame_super_punch(false);
    expect(heavy).toMatchObject({ id: '70', desc: 'super_punch', mp_mode: 1 });
    expect(heavy.expression).toBeUndefined();

    const [normal] = hit_next_frame_super_punch();
    expect(normal.id).toBe('70');
    expect(normal.expression).toContain('super_punch');
    expect(normal.mp).toBeUndefined();
  });

  it('按下重击键会命中 hit.h 的下帧', () => {
    const superPunch = { id: '70', desc: 'super_punch' };
    const entity = {
      lfw: { players: new Map() },
      world: {
        dataset: { key_hit_duration: 10, double_click_interval: 30 },
      },
      facing: 1,
      frame: { id: '0', state: 0, hit: { h: superPunch } },
      data: {},
      get_next_frame: (nf: unknown) => ({
        which: Array.isArray(nf) ? nf[0] : nf,
        frame: { id: '70' },
      }),
    } as unknown as Entity;
    const ctrl = new BaseController('1', entity);

    ctrl.start(GK.h);
    const ret = ctrl.update();

    expect(ret.kind).toBe('hit');
    expect(ret.keys).toBe('h');
    expect(ret.result?.which).toBe(superPunch);
  });

  it('cook 数据阶段为站立、行走帧生成 hit.h：手持武器同普攻，空手 super_punch', () => {
    const data = make_fighter('test');

    const a_hits = data.frames['0']?.hit?.a;
    const a_list = Array.isArray(a_hits) ? a_hits : a_hits ? [a_hits] : [];

    for (const id of ['0', 'walking_0', 'walking_1']) {
      const hits = data.frames[id]?.hit?.h;
      const list = Array.isArray(hits) ? hits : hits ? [hits] : [];
      expect(list.map((v) => v.id)).toEqual([
        '45',
        ['20', '25'],
        '55',
        '70',
      ]);
      // 武器投掷、武器挥击、喝饮料三个分支与普攻键一致
      expect(list[0].expression).toBe(
        a_list.find((v) => v.id === '45')?.expression,
      );
      expect(list[1].expression).toBe(
        a_list.find((v) => Array.isArray(v.id))?.expression,
      );
      expect(list[2].expression).toBe(
        a_list.find((v) => v.id === '55')?.expression,
      );
      expect(list[0].expression).toContain('holding_w_type');
      expect(list[1].expression).toContain('holding_w_type');
      expect(list[2].expression).toContain('holding_w_type');
      // 空手时仍直接进入 super_punch，不受 RequireSuperPunch 限制
      expect(list[3]).toMatchObject({ id: '70', desc: 'super_punch' });
      expect(list[3].expression).toBeUndefined();
      expect(list[3].mp).toBeUndefined();
    }

    expect(data.frames['running_0']?.hit?.h).toBeUndefined();
    expect(data.frames['heavy_obj_walk_0']?.hit?.h).toBeUndefined();
    expect(data.frames['210']?.hit?.h).toBeUndefined();

    // 原始数据里写 hit_h 时也能正常转换
    const raw_h = data.frames['220']?.hit?.h;
    const raw_list = Array.isArray(raw_h) ? raw_h : raw_h ? [raw_h] : [];
    expect(raw_list).toEqual([expect.objectContaining({ id: '60' })]);

    // 原攻击键的受击重击条件保持不变
    expect(
      a_list.find((v) => v.id === '70')?.expression,
    ).toContain('super_punch');
  });

  it('Rudolf、Henry、Hunter 的角色数据为重击 nextframe 设置 100 MP', () => {
    for (const id of [OID.Rudolf, OID.Henry, OID.Hunter]) {
      const data = make_fighter(id);
      for (const frame_id of ['0', '3', 'walking_0', 'walking_1']) {
        const h = data.frames[frame_id]?.hit?.h;
        const list = Array.isArray(h) ? h : h ? [h] : [];
        // 通用 cook 逻辑不关心角色 MP 消耗
        expect(list.find((v) => v.id === '70')?.mp).toBeUndefined();
      }

      make_fighter_special(data);

      for (const frame_id of ['0', '3', 'walking_0', 'walking_1']) {
        const h = data.frames[frame_id]?.hit?.h;
        const list = Array.isArray(h) ? h : h ? [h] : [];
        expect(list.find((v) => v.id === '70')).toMatchObject({
          id: '70',
          desc: 'super_punch',
          mp: 100,
        });
        expect(list.slice(0, -1).every((v) => v.mp === undefined)).toBe(true);
      }
    }

    for (const id of [OID.Dennis, OID.Template]) {
      const data = make_fighter(id);
      make_fighter_special(data);
      for (const frame_id of ['0', '3', 'walking_0', 'walking_1']) {
        const h = data.frames[frame_id]?.hit?.h;
        const list = Array.isArray(h) ? h : h ? [h] : [];
        expect(list.find((v) => v.id === '70')?.mp).toBeUndefined();
      }
    }
  });
});
