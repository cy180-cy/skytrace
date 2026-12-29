// Metres. Pivot positions, mesh sizing and contact height use one skeleton.
// Landing has a slight bend at the knee, with the boot level on the deck.
export const RIG=Object.freeze({
 hipY:.012,thigh:2.71,shin:3.26,upperY:.512,collar:.59,arm:2.21,forearm:2.084,
 stance:.154,hipBend:.081,kneeBend:-.145,sole:.853,deck:.178
})
const {hipY,thigh,shin,stance,hipBend,kneeBend,sole,deck}=RIG
export const BOOT_HEIGHT=(thigh*Math.cos(hipBend)+shin*Math.cos(hipBend+kneeBend))*Math.cos(stance)-hipY+sole
export const FOOT=BOOT_HEIGHT+deck
