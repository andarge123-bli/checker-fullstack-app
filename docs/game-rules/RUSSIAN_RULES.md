# Official Russian Checkers Rules (`RUSSIAN_V1`)

1. **Board**: 8×8 grid; play occurs exclusively on the 32 dark squares. Each side starts with 12 men.
2. **Movement**: Men move 1 square diagonally forward onto empty squares.
3. **Captures**: Men capture diagonally **forward and backward** over adjacent enemy pieces onto an empty landing square. Capturing is mandatory whenever a capture is available.
4. **Multi-Capture Chains**: Players must continue capturing along the chain until no further captures remain from the landing square. Captured pieces cannot be jumped twice in the same turn and are removed at the end of the move.
5. **Mid-Capture Promotion**: If a man lands on the opponent's back rank during a capture sequence and can continue capturing, it immediately promotes to a King and continues capturing as a King in the same turn.
6. **Flying Kings**: Kings move any number of empty squares diagonally forward or backward and capture enemy pieces at any distance along a diagonal, landing on any empty square beyond the captured piece (choosing squares that allow continuation if any exist).
7. **Victory & Draw**: A player with zero pieces or zero legal moves loses. Thirty consecutive half-moves without a man advance or capture results in a draw.
