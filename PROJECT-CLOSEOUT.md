# Memory Lab: project closeout

This is an archive of the R20 experimental tree, not a release or a proposed
merge. The local source commit was 6607028. Related archive branches retain
distinct experimental end states.

- Public main at ce9ffd8 includes browser capture, portable evidence handoff,
  and verification of selected release rules across matched runs. The included
  RxJS fixture was verified in Chromium. The known OpenLayers comparison
  documents 8 to 0 after repair, versus 8 to 8 unchanged. These are
  known-fixture validations, not independent leak discovery.
- R4 remains the local comparison baseline. R14 improved narrow held-out
  Top 3 action attribution from 1/6 to 3/6 in both repetitions and reduced
  review rows from 23 to 15. It did not replace the default ranking.
- R20 left true anomaly hits at 1/3/10 of 22 at Top 1/3/10. Each independent
  capture displaced one genuine anomaly formerly ranked 15th; MRR fell from
  0.15083 to 0.14780. See [R20 details](examples/family-exchange/decision.md).
- The isolated scheduler passed 8 focused checks on its own baseline. It is
  archived separately: the patch does not directly apply to current main,
  which already has its own bounded scheduler.
- No formal blind benchmark was completed. Reliable independent discovery
  of unknown leaks has not been demonstrated.

Generated heaps are excluded. Reports relying on original frozen heaps are
historical records; rerunning those validations requires recapturing inputs.
