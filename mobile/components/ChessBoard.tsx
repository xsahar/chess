
import { useLayoutEffect, useRef, useState } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { Chess, Square } from "chess.js";

import { colors } from "../theme/colors";

type Props = {
  game: Chess;
  color: "white" | "black";
  selected: Square | null;
  onSquarePress: (square: Square) => void;
};

type MovingPiece = {
  to: Square;
  glyph: string;
  color: "w" | "b";
  id: number;
};

const pieces: Record<string, string> = {
  wk: "♔",
  wq: "♕",
  wr: "♖",
  wb: "♗",
  wn: "♘",
  wp: "♙",
  bk: "♚",
  bq: "♛",
  br: "♜",
  bb: "♝",
  bn: "♞",
  bp: "♟",
};

const FILES = "abcdefgh";
const BORDER = 2;
const DURATION = 220;

function position(
  square: Square,
  orientation: "white" | "black"
) {
  const file = FILES.indexOf(square[0]);
  const rank = Number(square[1]);

  return orientation === "white"
    ? { x: file, y: 8 - rank }
    : { x: 7 - file, y: rank - 1 };
}

export default function ChessBoard({
  game,
  color,
  selected,
  onSquarePress,
}: Props) {
  const fen = game.fen();

  const [boardSize, setBoardSize] = useState(0);
  const [moving, setMoving] = useState<MovingPiece | null>(null);

  const offset = useRef(
    new Animated.ValueXY({ x: 0, y: 0 })
  ).current;

  const previousFen = useRef(fen);
  const previousColor = useRef(color);
  const animationId = useRef(0);

  const tile = Math.max(0, boardSize - BORDER * 2) / 8;
  const pieceSize = Math.max(12, tile * 0.72);

  useLayoutEffect(() => {
    const changed = previousFen.current !== fen;
    const rotated = previousColor.current !== color;

    previousFen.current = fen;
    previousColor.current = color;

    if (!changed && !rotated) return;

    animationId.current += 1;
    const id = animationId.current;

    offset.stopAnimation();
    setMoving(null);

    if (!changed || rotated || tile <= 0) return;

    const last = game.history({ verbose: true }).slice(-1)[0];
    if (!last) return;

    const glyph = pieces[last.color + last.piece];
    if (!glyph) return;

    const from = position(last.from, color);
    const to = position(last.to, color);

    offset.setValue({
      x: from.x * tile,
      y: from.y * tile,
    });

    setMoving({
      to: last.to,
      glyph,
      color: last.color,
      id,
    });

    Animated.timing(offset, {
      toValue: {
        x: to.x * tile,
        y: to.y * tile,
      },
      duration: DURATION,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && animationId.current === id) {
        setMoving(null);
      }
    });
  }, [fen, color, game, offset, tile]);

  const files =
    color === "white"
      ? [...FILES]
      : [...FILES].reverse();

  const ranks =
    color === "white"
      ? [8, 7, 6, 5, 4, 3, 2, 1]
      : [1, 2, 3, 4, 5, 6, 7, 8];

  const legalTargets = selected
    ? game
        .moves({ square: selected, verbose: true })
        .map(move => move.to)
    : [];

  function renderPiece(
    glyph: string,
    pieceColor: "w" | "b"
  ) {
    return (
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[
          styles.piece,
          {
            fontSize: pieceSize,
            color:
              pieceColor === "w"
                ? "#FFF8E8"
                : "#1C222B",
          },
        ]}
      >
        {glyph}
      </Text>
    );
  }

  return (
    <View
      style={styles.board}
      onLayout={event => {
        const width = event.nativeEvent.layout.width;

        setBoardSize(previous =>
          Math.abs(previous - width) > 0.5
            ? width
            : previous
        );
      }}
    >
      {tile > 0 &&
        ranks.map(rank =>
          files.map(file => {
            const square = `${file}${rank}` as Square;
            const piece = game.get(square);

            const dark =
              (FILES.indexOf(file) + rank) % 2 === 0;

            const coords = position(square, color);

            return (
              <Pressable
                key={square}
                onPress={() => onSquarePress(square)}
                style={[
                  styles.square,
                  {
                    left: coords.x * tile,
                    top: coords.y * tile,
                    width: tile,
                    height: tile,
                    backgroundColor: dark
                      ? colors.boardDark
                      : colors.boardLight,
                  },
                  selected === square &&
                    styles.selected,
                ]}
              >
                {piece &&
                  moving?.to !== square &&
                  renderPiece(
                    pieces[piece.color + piece.type],
                    piece.color
                  )}

                {legalTargets.includes(square) && (
                  <View
                    pointerEvents="none"
                    style={styles.target}
                  />
                )}
              </Pressable>
            );
          })
        )}

      {moving && tile > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.movingPiece,
            {
              width: tile,
              height: tile,
              transform: offset.getTranslateTransform(),
            },
          ]}
        >
          {renderPiece(moving.glyph, moving.color)}
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  board: {
    width: "96%",
    maxWidth: 440,
    aspectRatio: 1,
    alignSelf: "center",
    borderWidth: BORDER,
    borderColor: colors.border,
    overflow: "hidden",
    position: "relative",
    backgroundColor: colors.boardLight,
  },

  square: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },

  piece: {
    textAlign: "center",
    textAlignVertical: "center",
    includeFontPadding: false,
    fontWeight: "normal",
    padding: 0,
    margin: 0,
    textShadowColor: "rgba(0,0,0,0.2)",
    textShadowRadius: 1,
  },

  selected: {
    backgroundColor: colors.boardSelected,
  },

  target: {
    position: "absolute",
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "rgba(30,100,50,0.4)",
  },

  movingPiece: {
    position: "absolute",
    top: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
});
