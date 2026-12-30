import { useEffect, useState } from "react";
import { isDesktop } from "../platform/desktop";
import {
  getLyricsAnnotations,
  getLyricsDocument,
  getLyricsState,
  listenLyrics,
  type Annotation,
  type LyricsDocument,
  type LyricsState,
} from "../platform/lyrics";

const emptyAnnotations: readonly Annotation[] = [];

export function useLyrics(readDocument = true) {
  const [state, setState] = useState<LyricsState>();
  const [data, setData] = useState<{ id: number; document: LyricsDocument }>();
  const [decoration, setDecoration] = useState<{
    id: number;
    items: Annotation[];
  }>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!isDesktop()) return;
    let disposed = false;
    function update(next: LyricsState) {
      if (!disposed)
        setState((current) =>
          !current || next.revision > current.revision ? next : current,
        );
    }
    const subscription = listenLyrics(update);
    void subscription
      .then(getLyricsState)
      .then(update)
      .catch(() => {
        if (!disposed) setError("The lyrics engine could not be reached");
      });
    return () => {
      disposed = true;
      void subscription.then((unlisten) => unlisten()).catch(() => undefined);
    };
  }, []);
  const id = state?.documentId;
  const generation = state?.generation;
  useEffect(() => {
    if (!readDocument || id == null || generation == null) return;
    let disposed = false;
    void getLyricsDocument(id, generation)
      .then((document) => {
        if (!disposed) setData({ id, document });
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
    };
  }, [id, generation, readDocument]);
  const revision = state?.annotationRevision;
  const count = state?.annotationCount ?? 0;
  useEffect(() => {
    if (
      !readDocument ||
      id == null ||
      generation == null ||
      revision == null ||
      !count
    )
      return;
    let disposed = false;
    void getLyricsAnnotations(id, generation, revision)
      .then((items) => {
        if (!disposed) setDecoration({ id, items });
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
    };
  }, [id, generation, revision, count, readDocument]);
  return {
    state,
    annotations:
      count && decoration?.id === id
        ? (decoration?.items ?? emptyAnnotations)
        : emptyAnnotations,
    document: data?.id === id ? data?.document : undefined,
    error,
  };
}

export type LiveLyrics = ReturnType<typeof useLyrics>;
