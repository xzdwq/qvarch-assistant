import { emptyWorkingState, type WorkingState } from '../../../shared/releaseGit';

/** What asks git for the working folder's state in one call (see parseWorkingState). */
export const WORKING_STATE_ARGS = ['status', '--porcelain=v2', '--branch'];

/** The branch git names when HEAD is on a commit, not on a branch. */
const DETACHED = '(detached)';
/** No change on this side in the v2 XY codes. */
const UNCHANGED = '.';

/** The headers of `status --porcelain=v2 --branch`. */
const HEADERS: Record<string, (value: string, state: WorkingState) => void> = {
  'branch.head': (value, state) => void (state.current = value === DETACHED ? '' : value),
  'branch.upstream': (value, state) => void (state.upstream = value),
  'branch.ab': (value, state) => {
    const m = /^\+(\d+) -(\d+)$/.exec(value);
    if (m) [state.ahead, state.behind] = [Number(m[1]), Number(m[2])];
  },
};

/** Staged / unstaged from the XY code of a tracked file. */
function readChange(xy: string, state: WorkingState): void {
  state.hasTracked = true;
  if (xy[0] !== UNCHANGED) state.hasStaged = true;
  if (xy[1] !== UNCHANGED) state.hasUnstaged = true;
}

/** `git status --porcelain=v2 --branch` → the folder's state; an untracked file is unstaged, but not tracked. */
export function parseWorkingState(raw: string, cherryPick: boolean): WorkingState {
  const state: WorkingState = { ...emptyWorkingState(), cherryPick };
  for (const line of raw.split(/\r?\n/)) {
    const [kind, name] = line.split(' ', 2);
    switch (kind) {
      case '#':
        HEADERS[name]?.(line.slice(kind.length + name.length + 2), state);
        break;
      case '1': // changed
      case '2': // renamed or copied
      case 'u': // unmerged
        readChange(name, state);
        break;
      case '?':
        state.hasUnstaged = true;
        break;
    }
  }
  return state;
}
