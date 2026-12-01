# Ethiopian Checkers Rules Specification (`ETHIOPIAN_V1`)

**Status**: `AWAITING_RULES_APPROVAL`

Ethiopian Checkers (Dama) has important regional rule variations (board dimensions, King movement range, backward man capture permissions, and multi-capture constraints). Per project governance, this platform does **not** guess or falsely advertise unapproved rules as final.

## Configurable Specification Flags (`ETHIOPIAN_V1`)
- `boardSize`: `8` (configurable)
- `mandatoryCapture`: `true`
- `backwardManCapture`: `false` (pending owner confirmation)
- `flyingKings`: `true` (pending owner confirmation)
- `midCapturePromotion`: `false` (pending owner confirmation)

## Activation Workflow
Once the project owner confirms the exact Ethiopian ruleset, an authorized `ADMIN` or `SUPER_ADMIN` can update the parameters and approve `ETHIOPIAN_V1` in the **Admin Console -> Rules Management** tab, unlocking ranked and tournament play.
