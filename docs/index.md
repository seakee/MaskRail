# MaskRail Documentation

MaskRail documentation is organized by language so the content can later be published as a standalone GitHub Pages site without changing the URL shape again.

## Choose a Language

- [English](./en/)
- [简体中文](./zh-CN/)

## Directory Shape

Every language uses the same structure:

```txt
docs/{locale}/
  product/
  tools/
  deployment/
  development/
  legal/
```

Shared images and reusable assets belong in `docs/assets/`.

The GitHub Pages workflow still deploys MaskRail Studio from `apps/studio/dist/`. This locale-aware docs tree can be published as a dedicated docs site later without moving pages again.
