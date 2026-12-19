import { describe, expect, it } from 'vitest';
import matchFixture from './__fixtures__/stratz-match.json';
import matchesFixture from './__fixtures__/stratz-matches.json';
import { stratzDetail, stratzProfile, stratzSummary, type StratzMatch, type StratzMatchFull } from './normalize-stratz';

const OWNER = '123456789';
const [ranked, turbo, without] = matchesFixture.player.matches as StratzMatch[];

describe('stratzSummary', () => {
  it('converts a ranked win with exact position and party size', () => {
    expect(stratzSummary(ranked, OWNER)).toEqual({
      key: '123456789:7000000003',
      accountId: OWNER,
      matchId: 7000000003,
      startTime: 1765000300,
      duration: 2400,
      win: true,
      heroId: 1,
      kills: 12,
      deaths: 2,
      assists: 8,
      gameMode: 22,
      lobbyType: 7,
      partySize: 2,
      position: 1,
      gpm: 650,
      xpm: 720,
      lastHits: 320,
      heroDamage: 30000,
      towerDamage: 8000,
    });
  });

  it('marks a dire player as losing when radiant won, solo party, turbo/unranked', () => {
    const s = stratzSummary(turbo, OWNER)!;
    expect(s.win).toBe(false);
    expect(s.partySize).toBe(1);
    expect(s.gameMode).toBe(23);
    expect(s.lobbyType).toBe(0);
    expect(s.position).toBe(4);
  });

  it('passes numeric game mode and lobby type through', () => {
    const m = { ...without, players: [{ ...ranked.players[0] }] };
    const s = stratzSummary(m, OWNER)!;
    expect(s.gameMode).toBe(22);
    expect(s.lobbyType).toBe(7);
  });

  it('falls back to the lane estimate when STRATZ has no position', () => {
    const me = { ...ranked.players[0], position: null, lane: 'MID_LANE' };
    expect(stratzSummary({ ...ranked, players: [me] }, OWNER)!.position).toBe(2);
  });

  it('returns null when the account is not in the match', () => {
    expect(stratzSummary(without, OWNER)).toBeNull();
  });
});

describe('stratzProfile', () => {
  it('maps name, avatar and season rank', () => {
    expect(stratzProfile(matchesFixture.player.steamAccount, OWNER)).toEqual({
      accountId: OWNER,
      name: 'Owner',
      avatar: 'https://avatars.steamstatic.com/abc_full.jpg',
      rankTier: 54,
    });
  });

  it('is null without a steam account', () => {
    expect(stratzProfile(null, OWNER)).toBeNull();
  });
});

describe('stratzDetail', () => {
  const d = stratzDetail(matchFixture.match as StratzMatchFull);

  it('converts match fields and advantage graphs', () => {
    expect(d.matchId).toBe(7000000003);
    expect(d.radiantWin).toBe(true);
    expect(d.gameMode).toBe(22);
    expect(d.lobbyType).toBe(7);
    expect(d.radiantGoldAdv).toEqual([0, 150, -200, 900]);
    expect(d.radiantXpAdv).toEqual([0, 100, 50, 700]);
  });

  it('sums team kills into scores', () => {
    expect(d.radiantScore).toBe(1 + 2 + 3 + 4 + 5);
    expect(d.direScore).toBe(6 + 7 + 8 + 9 + 10);
  });

  it('converts players, including anonymous ones', () => {
    expect(d.players).toHaveLength(10);
    expect(d.players[0]).toMatchObject({
      accountId: 123456789,
      name: 'Owner',
      rankTier: 54,
      isRadiant: true,
      items: [1, 2, 0, 4, 5, 6],
      neutralItem: 300,
      netWorth: 15000,
      denies: 5,
    });
    expect(d.players[9]).toMatchObject({ accountId: null, name: null, isRadiant: false });
  });
});
