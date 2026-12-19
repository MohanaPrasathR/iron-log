# models/muscles.bin: license and credits

`models/muscles.bin` is the anatomy figure in the muscle picker. It is **not** under the MIT License that covers the rest of LastSet. It is shared under the
[Creative Commons Attribution-ShareAlike 4.0 International License](https://creativecommons.org/licenses/by-sa/4.0/) (CC BY-SA 4.0).

## Where it comes from

- **Z-Anatomy**, the libre 3D atlas of anatomy. 3D models and anatomy by Kousaku Okubo and Gauthier Kervyn. CC BY-SA 4.0.
  The muscular and skeletal systems, as shared in the Z-Anatomy app repository at commit
  [`4ef7d59`](https://github.com/LluisV/Z-Anatomy/tree/4ef7d59f4a2cc002f65ebd2bbb395ae4df3a5faf/Resources/Models/FBX):
  `MuscularSystem100.fbx` and `SkeletalSystem100.fbx`.
  Z-Anatomy's own license notes (Z-LICENSE) say the human model shared before 2027 is under CC BY-SA 4.0.
- **BodyParts3D**, The Database Center for Life Science (DBCLS), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), which Z-Anatomy is based on.

## What was changed

`tools/build-muscles.mjs` made it from those two files:

- left out bursae, tendon sheaths, fasciae, the scalp, the throat, the eye muscles, the floor of the pelvis, the teeth, the ear bones and every part that does not show from outside;
- simplified the shapes (meshoptimizer), scaled them to the app's units and put the feet on the floor;
- added two plain eyeballs;
- labelled each muscle with LastSet's muscle groups (Chest, Back, Shoulders, Arms, Legs, Abs, Neck).

## Build it again

```
npm i --prefix <deps-dir> three@0.170.0 meshoptimizer@0.22.0
node tools/build-muscles.mjs MuscularSystem100.fbx SkeletalSystem100.fbx <deps-dir>
```
