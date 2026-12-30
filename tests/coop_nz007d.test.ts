import { describe, expect, it } from 'vitest';
import {
  HOST_ACTIVE_TIMEOUT_MS,
  HOST_LOADING_TIMEOUT_MS,
  CoopManager,
  getHostWatchdogTimeoutMs,
} from '../src/net/CoopManager';
import { getSquadSpawnOffset, parseCoopMessage } from '../src/net/CoopProtocol';

function makeCoop() {
  const events: string[] = [];
  const mgr = new CoopManager({
    onStatus: (s) => events.push(`status:${s}`),
    onMessage: () => {},
    onPeerLeave: (id) => events.push(`leave:${id}`),
    onHostDisconnect: () => events.push('host_disconnect'),
  });
  return { mgr, events };
}

describe('NZ-007D loading watchdog & authoritative 4-player spawn slots', () => {
  it('assigns unique spawn slots 0, 1, 2, 3 with >= 1.5m pairwise separation for 4 players', () => {
    const { mgr: host } = makeCoop();
    host.role = 'host';
    host.localId = 'nz_h_host0001';
    const peers = (host as unknown as { peers: Set<string> }).peers;
    peers.add('nz_c_charlie3');
    peers.add('nz_c_alpha001');
    peers.add('nz_c_bravo002');

    const map = host.assignSpawnSlots();
    expect(Object.values(map).sort()).toEqual([1, 2, 3]);
    expect(host.getSpawnSlotIndex()).toBe(0);

    const parsed = parseCoopMessage({ type: 'start', mapId: 'depot', difficulty: 'soldier', spawnSlots: map });
    expect(parsed && parsed.type === 'start' ? parsed.spawnSlots : null).toEqual(map);

    const positions = [0, 1, 2, 3].map((slot) => getSquadSpawnOffset(slot));
    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        const d = Math.hypot(positions[i].dx - positions[j].dx, positions[i].dz - positions[j].dz);
        expect(d).toBeGreaterThanOrEqual(1.5);
      }
    }

    // Verify each client applies its host-assigned slot uniquely regardless of peer arrival order
    const clients = ['nz_c_alpha001', 'nz_c_bravo002', 'nz_c_charlie3'].map((id) => {
      const { mgr } = makeCoop();
      mgr.role = 'client';
      mgr.localId = id;
      mgr.applyAssignedSlots(map);
      return mgr.getSpawnSlotIndex();
    });
    expect(clients.sort()).toEqual([1, 2, 3]);
  });

  it('parses welcome message slot field strictly inside 1..3', () => {
    const base = {
      type: 'welcome',
      mapId: 'depot',
      difficulty: 'soldier',
      round: 1,
      zombiesToSpawn: 0,
      powerOn: false,
      openDoors: [],
      windowBoards: {},
      activeZombies: [],
      started: true,
    };
    const ok = parseCoopMessage({ ...base, slot: 2 });
    expect(ok && ok.type === 'welcome' ? ok.slot : undefined).toBe(2);
    const bad = parseCoopMessage({ ...base, slot: 9 });
    expect(bad && bad.type === 'welcome' ? bad.slot : undefined).toBeUndefined();
  });

  it('keeps 25s loading timeout active until cleared and restores 7s active timeout', () => {
    const { mgr } = makeCoop();
    expect(getHostWatchdogTimeoutMs(true)).toBe(HOST_LOADING_TIMEOUT_MS);
    expect(getHostWatchdogTimeoutMs(false)).toBe(HOST_ACTIVE_TIMEOUT_MS);
    expect(HOST_LOADING_TIMEOUT_MS).toBe(25000);
    expect(HOST_ACTIVE_TIMEOUT_MS).toBe(7000);

    mgr.setHostLoading(true);
    expect(mgr.isHostLoading()).toBe(true);
    expect(mgr.getActiveWatchdogTimeoutMs()).toBe(25000);

    mgr.setHostLoading(false);
    expect(mgr.isHostLoading()).toBe(false);
    expect(mgr.getActiveWatchdogTimeoutMs()).toBe(7000);
  });
});
