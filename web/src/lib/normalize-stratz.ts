// Converts STRATZ GraphQL responses into StatWeaver's records, reusing the OpenDota converters.
// Queries, enum tables and field mapping were carried over from the original single-file panel.
import { estimatePosition, toDetail, toSummary, type OdPlayerMatch } from '@/lib/normalize';
import type { AccountId, AccountProfile, MatchDetail, MatchSummary, Position } from '@/lib/types';

export const Q_MATCHES = `query ($id: Long!, $take: Int!, $skip: Int!) {
  player(steamAccountId: $id) {
    steamAccount { name avatar seasonRank }
    matches(request: { take: $take, skip: $skip }) {
      id startDateTime durationSeconds gameMode lobbyType didRadiantWin
      players {
        steamAccountId isRadiant partyId heroId position lane kills deaths assists
        goldPerMinute experiencePerMinute numLastHits heroDamage towerDamage
        steamAccount { name }
      }
    }
  }
}`;

export const Q_MATCH = `query ($id: Long!) {
  match(id: $id) {
    id startDateTime durationSeconds gameMode lobbyType didRadiantWin radiantNetworthLeads radiantExperienceLeads
    players {
      steamAccountId isRadiant heroId level kills deaths assists numLastHits numDenies goldPerMinute experiencePerMinute
      networth heroDamage towerDamage heroHealing item0Id item1Id item2Id item3Id item4Id item5Id neutral0Id
      steamAccount { name seasonRank }
    }
  }
}`;

// matchCount is a public total; the match list shows whether this token can see the account's matches.
export const Q_VERIFY = `query ($id: Long!) {
  player(steamAccountId: $id) { steamAccount { name } matches(request: { take: 1 }) { id } }
}`;

export interface StratzSteamAccount {
  name?: string | null;
  avatar?: string | null;
  seasonRank?: number | null;
}
type Enum = string | number | null;
export interface StratzPlayer {
  steamAccountId: number | null;
  isRadiant: boolean;
  partyId?: number | null;
  heroId: number;
  position?: Enum;
  lane?: Enum;
  kills: number;
  deaths: number;
  assists: number;
  goldPerMinute?: number | null;
  experiencePerMinute?: number | null;
  numLastHits?: number | null;
  heroDamage?: number | null;
  towerDamage?: number | null;
  steamAccount?: StratzSteamAccount | null;
}
export interface StratzMatch {
  id: number;
  startDateTime: number;
  durationSeconds: number;
  gameMode: Enum;
  lobbyType: Enum;
  didRadiantWin: boolean;
  players: StratzPlayer[];
}
export interface StratzPlayerFull extends StratzPlayer {
  level?: number | null;
  numDenies?: number | null;
  networth?: number | null;
  heroHealing?: number | null;
  item0Id?: number | null;
  item1Id?: number | null;
  item2Id?: number | null;
  item3Id?: number | null;
  item4Id?: number | null;
  item5Id?: number | null;
  neutral0Id?: number | null;
}
export interface StratzMatchFull extends Omit<StratzMatch, 'players'> {
  radiantNetworthLeads?: number[] | null;
  radiantExperienceLeads?: number[] | null;
  players: StratzPlayerFull[];
}
export interface StratzMatchesPage {
  player: { steamAccount: StratzSteamAccount | null; matches: StratzMatch[] | null } | null;
}

// Index = OpenDota game_mode id.
const MODES = ['NONE', 'ALL_PICK', 'CAPTAINS_MODE', 'RANDOM_DRAFT', 'SINGLE_DRAFT', 'ALL_RANDOM', 'INTRO', 'THE_DIRETIDE',
  'REVERSE_CAPTAINS_MODE', 'THE_GREEVILING', 'TUTORIAL', 'MID_ONLY', 'LEAST_PLAYED', 'NEW_PLAYER_POOL', 'COMPENDIUM_MATCHMAKING',
  'CUSTOM', 'CAPTAINS_DRAFT', 'BALANCED_DRAFT', 'ABILITY_DRAFT', 'EVENT', 'ALL_RANDOM_DEATH_MATCH', 'SOLO_MID', 'ALL_PICK_RANKED',
  'TURBO', 'MUTATION'];
const LOBBIES: Record<string, number> = { UNRANKED: 0, PRACTICE: 1, TOURNAMENT: 2, TUTORIAL: 3, COOP_VS_BOTS: 4, TEAM_MATCH: 5,
  SOLO_QUEUE: 6, RANKED: 7, SOLO_MID: 8, BATTLE_CUP: 9, LOCAL_BOTS: 10, SPECTATOR: 11, EVENT: 12, GAUNTLET: 13, NEW_PLAYER: 14,
  FEATURED: 15 };
const LANES: Record<string, number> = { SAFE_LANE: 1, MID_LANE: 2, OFF_LANE: 3, JUNGLE: 4 };

const mode = (v: Enum) => (typeof v === 'number' ? v : Math.max(0, MODES.indexOf(String(v))));
const lobby = (v: Enum) => (typeof v === 'number' ? v : (LOBBIES[String(v)] ?? -1));
const exactPosition = (v: Enum): number => +(String(v ?? '').match(/POSITION_(\d)/)?.[1] ?? 0);

export function stratzProfile(acc: StratzSteamAccount | null, accountId: AccountId): AccountProfile | null {
  if (!acc) return null;
  return { accountId, name: acc.name ?? null, avatar: acc.avatar ?? null, rankTier: acc.seasonRank ?? null };
}

export function stratzSummary(m: StratzMatch, accountId: AccountId): MatchSummary | null {
  const me = m.players.find((p) => String(p.steamAccountId) === accountId);
  if (!me) return null;
  const od: OdPlayerMatch = {
    match_id: m.id,
    player_slot: me.isRadiant ? 0 : 128,
    radiant_win: m.didRadiantWin,
    start_time: m.startDateTime,
    duration: m.durationSeconds,
    hero_id: me.heroId,
    kills: me.kills,
    deaths: me.deaths,
    assists: me.assists,
    game_mode: mode(m.gameMode),
    lobby_type: lobby(m.lobbyType),
    party_size:
      me.partyId != null ? m.players.filter((p) => p.partyId === me.partyId && p.isRadiant === me.isRadiant).length : 1,
    lane_role: LANES[String(me.lane)] ?? null,
    is_roaming: me.lane === 'ROAMING',
    gold_per_min: me.goldPerMinute ?? null,
    xp_per_min: me.experiencePerMinute ?? null,
    last_hits: me.numLastHits ?? null,
    hero_damage: me.heroDamage ?? null,
    tower_damage: me.towerDamage ?? null,
  };
  const exact = exactPosition(me.position ?? null);
  return { ...toSummary(od, accountId), position: (exact || estimatePosition(od)) as Position };
}

export function stratzDetail(m: StratzMatchFull): MatchDetail {
  const players = m.players.map((p) => ({
    account_id: p.steamAccountId,
    personaname: p.steamAccount?.name,
    rank_tier: p.steamAccount?.seasonRank,
    hero_id: p.heroId,
    player_slot: p.isRadiant ? 0 : 128,
    level: p.level,
    kills: p.kills,
    deaths: p.deaths,
    assists: p.assists,
    last_hits: p.numLastHits,
    denies: p.numDenies,
    gold_per_min: p.goldPerMinute,
    xp_per_min: p.experiencePerMinute,
    net_worth: p.networth,
    hero_damage: p.heroDamage,
    tower_damage: p.towerDamage,
    hero_healing: p.heroHealing,
    item_0: p.item0Id,
    item_1: p.item1Id,
    item_2: p.item2Id,
    item_3: p.item3Id,
    item_4: p.item4Id,
    item_5: p.item5Id,
    item_neutral: p.neutral0Id,
  }));
  const score = (radiant: boolean) =>
    m.players.filter((p) => p.isRadiant === radiant).reduce((s, p) => s + (p.kills || 0), 0);
  return toDetail({
    match_id: m.id,
    start_time: m.startDateTime,
    duration: m.durationSeconds,
    radiant_win: m.didRadiantWin,
    game_mode: mode(m.gameMode),
    lobby_type: lobby(m.lobbyType),
    radiant_score: score(true),
    dire_score: score(false),
    radiant_gold_adv: m.radiantNetworthLeads,
    radiant_xp_adv: m.radiantExperienceLeads,
    players,
  });
}
