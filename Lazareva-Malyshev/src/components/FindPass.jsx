import { useEffect, useRef, useState } from "react";
import { lesson } from "../data";
import { Poem, Tokens } from "./Text";

function lineCells(a, b) {
  const dr = b.r - a.r;
  const dc = b.c - a.c;
  if (dr !== 0 && dc !== 0 && Math.abs(dr) !== Math.abs(dc)) return null;
  const steps = Math.max(Math.abs(dr), Math.abs(dc));
  const sr = dr === 0 ? 0 : dr / Math.abs(dr);
  const sc = dc === 0 ? 0 : dc / Math.abs(dc);
  const cells = [];
  for (let i = 0; i <= steps; i += 1) cells.push({ r: a.r + sr * i, c: a.c + sc * i });
  return cells;
}

function readCells(cells) {
  return cells.map((cell) => lesson.grid[cell.r][cell.c]).join("");
}

export function FindPass({ onAgain }) {
  const [found, setFound] = useState({});
  const [last, setLast] = useState(null);
  const [already, setAlready] = useState(false);
  const [anchor, setAnchor] = useState(null);
  const [sounds, setSounds] = useState(false);
  const [missed, setMissed] = useState(false);
  const gridRef = useRef(null);
  const foundRef = useRef(found);
  const anchorRef = useRef(anchor);
  foundRef.current = found;
  anchorRef.current = anchor;

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return undefined;
    let start = null;
    let pid = null;

    const preview = (cells) => {
      grid.querySelectorAll(".preview").forEach((el) => el.classList.remove("preview"));
      (cells || []).forEach((cell) => {
        grid.querySelector(`[data-r="${cell.r}"][data-c="${cell.c}"]`)?.classList.add("preview");
      });
    };

    const cellAt = (x, y) => {
      const node = document.elementFromPoint(x, y);
      const el = node && node.closest ? node.closest(".cell") : null;
      if (!el || !grid.contains(el)) return null;
      return { r: +el.dataset.r, c: +el.dataset.c };
    };

    const commit = (cells) => {
      const forward = readCells(cells);
      const backward = readCells([...cells].reverse());
      const known = lesson.words.find(
        (word) => foundRef.current[word.ru] && (word.ru === forward || word.ru === backward),
      );
      if (known) {
        setLast(known.ru);
        setAlready(true);
        setMissed(false);
        return;
      }
      const hit = lesson.words.find(
        (word) => !foundRef.current[word.ru] && (word.ru === forward || word.ru === backward),
      );
      if (!hit) {
        setMissed(true);
        cells.forEach((cell) => {
          grid.querySelector(`[data-r="${cell.r}"][data-c="${cell.c}"]`)?.classList.add("miss");
        });
        window.setTimeout(() => {
          grid.querySelectorAll(".miss").forEach((el) => el.classList.remove("miss"));
        }, 420);
        return;
      }
      const next = { ...foundRef.current, [hit.ru]: cells };
      foundRef.current = next;
      anchorRef.current = null;
      setFound(next);
      setLast(hit.ru);
      setAlready(false);
      setMissed(false);
      setAnchor(null);
    };

    const onDown = (event) => {
      if (event.button !== 0) return;
      const cell = event.target.closest(".cell");
      if (!cell) return;
      start = { r: +cell.dataset.r, c: +cell.dataset.c };
      pid = event.pointerId;
      try {
        grid.setPointerCapture(event.pointerId);
      } catch {
        /* a real pointer can capture; a tap still works without it */
      }
      preview([start]);
      event.preventDefault();
    };

    const onMove = (event) => {
      if (start == null || event.pointerId !== pid) return;
      const end = cellAt(event.clientX, event.clientY);
      if (!end) return;
      preview(lineCells(start, end));
    };

    const onUp = (event) => {
      if (start == null || event.pointerId !== pid) return;
      const end = cellAt(event.clientX, event.clientY) || start;
      const dragged = lineCells(start, end);
      const moved = end.r !== start.r || end.c !== start.c;
      start = null;
      pid = null;
      preview(null);
      if (moved) {
        if (dragged && dragged.length > 1) {
          anchorRef.current = null;
          setAnchor(null);
          commit(dragged);
        }
        return;
      }
      const from = anchorRef.current;
      if (from) {
        const tapped = lineCells(from, end);
        if (tapped && tapped.length > 1) {
          anchorRef.current = null;
          setAnchor(null);
          commit(tapped);
          return;
        }
      }
      anchorRef.current = end;
      setAnchor(end);
      setMissed(false);
    };

    const onCancel = () => {
      start = null;
      pid = null;
      preview(null);
    };

    grid.addEventListener("pointerdown", onDown);
    grid.addEventListener("pointermove", onMove);
    grid.addEventListener("pointerup", onUp);
    grid.addEventListener("pointercancel", onCancel);
    return () => {
      grid.removeEventListener("pointerdown", onDown);
      grid.removeEventListener("pointermove", onMove);
      grid.removeEventListener("pointerup", onUp);
      grid.removeEventListener("pointercancel", onCancel);
    };
  }, []);

  const count = Object.keys(found).length;
  const lastWord = lesson.words.find((word) => word.ru === last);
  const done = count === lesson.words.length;

  const paintAt = (r, c) =>
    lesson.words.find((word) => (found[word.ru] || []).some((cell) => cell.r === r && cell.c === c))?.paint;

  return (
    <section>
      <p className="kicker">
        {count} / {lesson.words.length} · straight line, first letter to last
      </p>
      {missed ? (
        <p className="hint">That line is not in the list. Keep it straight, from the first letter to the last.</p>
      ) : null}

      <div className="board" ref={gridRef} role="grid" aria-label="Word search">
        {lesson.grid.map((row, r) =>
          [...row].map((letter, c) => {
            const paint = paintAt(r, c);
            const marked = anchor && anchor.r === r && anchor.c === c;
            return (
              <button
                type="button"
                className={marked ? "cell anchor" : "cell"}
                data-r={r}
                data-c={c}
                style={paint ? { background: paint } : undefined}
                lang="ru"
                key={`${r}-${c}`}
              >
                {letter}
              </button>
            );
          }),
        )}
      </div>

      {lastWord ? (
        <div className="found-line">
          <p className="kicker">{already ? "Already crossed out" : "You found"}</p>
          <Tokens words={[{ ru: lastWord.ru, tr: lastWord.tr }]} />
          <p className="gloss">{lastWord.en}</p>
        </div>
      ) : null}

      <ul className="chips">
        {lesson.words.map((word) => (
          <li
            key={word.ru}
            className={found[word.ru] ? "chip got" : "chip"}
            style={found[word.ru] ? { background: word.paint } : undefined}
            lang="ru"
          >
            {word.ru}
          </li>
        ))}
      </ul>

      {done ? (
        <section className="finale">
          <h2>Done</h2>
          <Poem lines={lesson.lines} sounds={sounds} />
          <div className="actions">
            <button className="btn" onClick={onAgain}>
              Read it again
            </button>
            <button className="btn ghost" onClick={() => setSounds((value) => !value)}>
              {sounds ? "Hide the sounds" : "Show how it sounds"}
            </button>
          </div>
        </section>
      ) : null}
    </section>
  );
}
