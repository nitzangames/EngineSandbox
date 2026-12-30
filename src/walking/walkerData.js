// The fixed step and contact clocks are shared by movement, playback and poses.
export const STEP = 1 / 60;
export const TRAVERSAL_VERSION = 23;
export const VAULT_END = 0.96;
export const LANDING_LOOKAHEAD = .26;
// Simulation seconds. Both performances reach toe-off and touchdown on this clock.
export const JUMP_LOAD = 0.24;
export const JUMP_FLIGHT = 0.56;
export const JUMP_LAND = JUMP_LOAD + JUMP_FLIGHT;
export const JUMP_END = JUMP_LAND + 0.32;

// Body-relative angles keep planted feet fixed as the root turns. The
// renderer samples these offsets just like the moving stride clock.
const footworkState = {
  load: 0, drive: 0, lateral: 0, curveLean: 0,
  guard: 0, cutFoot: 0, cutTime: 0, cutYaw: 0, cutX: 0, cutZ: 0, cutSprint: 0, turnAsk: 0,
  pivotFoot: 0, pivotClock: 0, pivotStart: 0, pivotEnd: 0,
  leftYaw: 0, rightYaw: 0, leftLift: 0, rightLift: 0,
  shownPivotFoot: 0, shownPivotClock: 0, shownPivotStart: 0, shownPivotEnd: 0,
  shownLeftYaw: 0, shownRightYaw: 0, shownLeftLift: 0, shownRightLift: 0
};

const vaultState = {
  movingClimb: 0,
  vaultFromWall: 0, vaultStyle: 0, vaultTime: VAULT_END, vaultReady: 0, stepVaultReady: 0, climbReady: 0, climbDepth: 0, vaultPhaseRate: 0, vaultStartX: 0, vaultStartZ: 0, vaultEndX: 0, vaultEndZ: 0,
  vaultJumpTime: 0, vaultEntryHeight: 0, vaultEntryVerticalSpeed: 0, vaultGapCatch: 0,
  vaultOnto: 0, vaultStartY: 0, vaultEndY: 0, vaultCrossDistance: 0, windowOffset: 0,
  vaultHandX: 0, vaultHandZ: 0, vaultTop: 0, vaultHandPitch: 0, vaultEntrySpeed: 0, vaultExitSpeed: 0
};

const ledgeJumpState = {
  jumpFace: -1, jumpSide: 0, gripFlight: 0,
  gripX: 0, gripZ: 0, gripY: 0, gripYaw: 0
};

const wallTurnState = {
  wallTurn: 0, turnTravel: 0, turnAngle: 0, turnFace: -1,
  turnX: 0, turnZ: 0, turnNX: 0, turnNZ: 0,
  turnOff: 0, turnOn: 0, turnSpeed: 0
};

const traversalState = {
  ...ledgeJumpState,
  ...wallTurnState,
  traversalVersion: TRAVERSAL_VERSION,
  action: 0,
  actionTime: 0,
  gripLock: 0,
  holdGrip: 0,
  face: -1,
  nx: 0,
  nz: 0,
  moveSign: 0,
  hangPhase: 0,
  hangLift: 0,
  hangBlend: 0,
  shimmy: 0,
  corner: 0,
  cornerX: 0,
  cornerZ: 0,
  cornerDir: 0,
  attachX: 0,
  attachZ: 0,
  attachY: 0,
  wallSpeed: 0,
  wallArc: 1,
  kickAim: 0,
  wallRise: 0,
  climbFace: -1,
  wallApproach: 0,
  wallShift: 0,
  wallKick: 0,
  wallGrace: 0,
  wallId: -1,
  wallBlend: 0,
  wallLean: 0,
  swingAngle: 0,
  swingRate: 0,
  swingPump: 0,
  swingBlend: 0,
  zipSpeed: 0,
  tideGrip: 0, gripTravel: 0, gripSpeed: 0, gripSlide: 0, paddle: 0, dropTarget: 0,
  catchVZ: 0,
  catchVY: 0,
  barFlight: 0,
  barReach: 0,
  reachBarY: 0,
  reachBarZ: 0,
  poleX: 0,
  poleZ: 0,
  poleY: 0,
  poleRadius: 0,
  ropeLength: 0,
  pivotY: 0,
  pivotZ: 0,
  impact: 0,
  impactTime: 0,
  impactDuration: 0,
  impactSpeed: 0,
  rollDirection: 0,
  fall: 0,
  jumpBuffer: 0,
  slideJump: 0,
  bank: 0,
  pitch: 0,
  balance: 0,
  beamPush: 0,
  beamLean: 0,
  narrow: 0,
  edge: 0,
  touchX: 0,
  touchZ: 0,
  touchWeight: 0,
  touchSide: 0,
  safety: 0
};

const jumpState = {
  gravity: 9.81,
  supportVZ: 0, supportVY: 0,
  // One-based index into the static pad recipe, from compression to landing.
  launchPad: 0,
  combatMoves: 0, airDuration: 0, edgeLeap: 0, highJump: 0, rollTap: 0, rollPrep: 0,
  // +1 pushes from the left, -1 from the right. Zero keeps the two-foot
  // jump and the independent poses for wall, grip and swing releases.
  launchFoot: 0, rebound: 0, touchIn: LANDING_LOOKAHEAD, touchSurface: 0,
  // Zero is an active standing jump. Negative means traversal owns flight.
  airSpeed: -1, airX: 0, airZ: 0, airYaw: 0, takeoffZ: 0
};

// Select the profile at spawn. Steering and weapon changes leave it intact.
// The adventure profile enables ledge moves. Set autoHurdle to sprint over
// marked, clear hurdles without a jump press.
export function createWalker(yaw = 0.63, options) {
  return { ...vaultState, ...traversalState, ...footworkState, ...jumpState, x: 0, z: 0, yaw, crouch: 0, slide: 0, slideRemaining: 0, crouchDown: 0, slideHeld: 0,
    vx: 0, vz: 0, leftStep: 0, rightStep: 0, backStep: 0, shownLeft: 0, shownRight: 0, shownBack: 0, shownLead: 0, lookYaw: 0, speed: 0, phase: 0.33, weight: 0, jog: 0, run: 0,
    adventureMoves: Number(options?.profile === 'adventure' || options?.profile === 'explorer'),
    explorerMoves: Number(options?.profile === 'explorer'),
    passage: 0, passageMix: 0, passageDir: 0, passageMotion: 0, passageTurn: 0, passageBrake: 0,
    passageTravel: 0, passageSpeed: 0,
    holdId: -1, nextHold: -1, aimHold: -1, transfer: 0, leadHand: 0,
    longReach: 0, reachX: 0, reachY: 0, reachHand: 0,
    autoHurdle: Number(options?.autoHurdle ?? false), cameraSprint: 0, followingSprint: 0, cornerStride: 0,
    bodyClearance: 0, forwardMantle: 0, queuedLedgeY: 0, slideQueued: 0, slideJumpBuffer: 0, groundY: 0, y: 0, verticalVelocity: 0, stepJumpX: 0, stepJumpZ: 0, stepJumpTop: 0, climbJumpQueued: 0, edgeGrace: 0, jumpTime: JUMP_END, jumpOriginY: 0, leap: 0, flightPhaseRate: 0 };
}

export const walkerFields = Object.keys(createWalker());

// Fields only the pose reads, each beside the walker field it follows.
export const shownFields = [['shownLeft', 'leftStep'], ['shownRight', 'rightStep'], ['shownBack', 'backStep'],
  ...['PivotFoot', 'PivotClock', 'PivotStart', 'PivotEnd', 'LeftYaw', 'RightYaw', 'LeftLift', 'RightLift']
    .map(k => ['shown' + k, k[0].toLowerCase() + k.slice(1)])];
export const vaultFields = Object.keys(vaultState);
