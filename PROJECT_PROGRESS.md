# Experimental status

The target is Figure 9 of Dai et al. The study uses the authors’ RF recordings, an independent one-source MUSIC scan, and freshly trained DeepAoANet models.

| Question | Result |
| --- | --- |
| Can we reproduce the original receiver scan? | A fixed steering coefficient gives all 331 recorded peak bins in the included diagnostic. In a separate bag, 684 timestamp-matched spectra also gave matching peaks. |
| Can the implementation recover known angles? | Six high-SNR synthetic cases recovered −30°, 0° and +30° at two spacings. Reversing antenna order reversed the estimated angle. |
| How closely did we reproduce the paper? | On 6,245 examples FC reached 47.69% within 2.5°. The paper reports approximately 80% for the neural models. Original test IDs and the precise 0 dB calibration remain unknown. |
| How well does FC transfer? | On 1,249 matched zero-offset frames the equal-session MAE was 2.13° on familiar recordings, 19.86° on unseen recordings and 39.07° on unseen sessions. At matched training size, including target-session frames reduced MAE to 1.92°. |
| What happens with two sources? | FC detected two sources in 94.76% of the 6,300 synthetic mixtures. It detected both and placed both angles within 2.5° in 7.38%. |

The full training and matched evaluations ran in Colab. A consolidated training script is available for reruns. The public report includes the original exported CDF and aggregate tables. The paired prediction file for regenerating that CDF remains in the completed Drive run.

[CPU verification, inference and holdout instructions](figure9/holdouts/README.md) · [Figure 9 results](figure9/reports/Figure9_results.md) · [Two-source results](two_source/README.md) · [Defense slides](defense/DeepAoANet_results.pdf)

The [added-noise sweep](figure9/reports/Figure9_results.md#sensitivity-to-added-noise) is complete across seven ratios and three noise draws.

The personal Drive migration was verified in Colab. All 75 raw bags extracted successfully, the report reproduced the published hit counts, and FC and CNN both loaded with the saved scaler. The two project ZIPs accounted for all 512 entries, including a regenerated PDF retained alongside its backup version.

The [DeepMIMO ASU Campus evaluation](deepmimo/README.md) is complete for the 100-position direct-path and coherent multipath benchmark. It includes the angle audit, frozen FC comparison, path-strength diagnostic and a three-receiver spectrum replay verified against the saved predictions.

Next deliverable is an interactive demo using the verified spectrum replay. Campus-specific FC adaptation is a possible follow-up experiment.
