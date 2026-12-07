# MaskRail Documentation

MaskRail documentation is organized by language and built directly from this directory into the standalone docs site ([doc.maskrail.com](https://doc.maskrail.com)) without changing URL shapes.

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

The GitHub Pages workflow deploys MaskRail Studio from `apps/studio/dist/`, while `apps/docs` builds this locale-aware docs tree into `apps/docs/dist/` for `doc.maskrail.com`.
