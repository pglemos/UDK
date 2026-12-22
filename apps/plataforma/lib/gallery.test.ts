import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { galleries, galleryVideos } from "./gallery";

const publicRoot = path.resolve(import.meta.dirname, "../public");
const size = (file: string) => fs.statSync(path.join(publicRoot, file)).size;

describe("galeria 2026", () => {
  it("publica cada foto uma vez, com arquivo e descrição", () => {
    const photos = galleries.flatMap((album) => album.photos);
    expect(new Set(photos.map(({ src }) => src)).size).toBe(photos.length);
    for (const { src, alt } of photos) {
      expect(size(src)).toBeGreaterThan(1024);
      expect(alt.length).toBeGreaterThan(10);
    }
  });

  it("entrega vídeo e capa abaixo do limite de arquivo do Git", () => {
    for (const { src, poster } of galleryVideos) {
      expect(size(poster)).toBeGreaterThan(1024);
      expect(size(src)).toBeLessThan(100 * 1024 * 1024);
    }
  });
});
