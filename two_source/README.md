# Can DeepAoANet locate two sources?

I evaluated the Figure 9 FC and CNN models on 6,300 synthetic mixtures made from 360 held-out measured frames across six recording-session pairs. The mixtures reuse frames. Each input has two labeled arrival angles and 128 features.

| Measure | FC | CNN |
| --- | ---: | ---: |
| Correctly detected two sources | 94.76% | 80.16% |
| Mean absolute error per angle across all mixtures | 8.58° | 11.39° |
| Correct count and both angles within 10° | 58.37% | 38.37% |
| Correct count and both angles within 2.5° | 7.38% | 4.13% |

I classified a mixture as two-source when its predicted probability reached 0.5. I matched the lower predicted angle to the lower true angle and the higher to the higher. Both end-to-end percentages use all 6,300 mixtures as their denominator.

FC counted two sources correctly in 5,970 cases. Within that group, it placed both estimates within 2.5° in 465 cases, exactly one in 2,504, and neither in 3,001. CNN counted two correctly in 5,050 cases, with 260, 1,904 and 2,886 cases in those respective categories. These results describe synthetic superpositions of recorded IQ under the chosen mixing protocol.

![Source count and localization by true angular separation](two_source_heldout_results.png)

Run `python score.py` to regenerate the overall metrics from the included predictions using Python’s standard library. [Metrics CSV](metrics.csv) · [Figure PDF](two_source_heldout_results.pdf)
