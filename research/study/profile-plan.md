# Does a learned pilot preserve what makes two profiles different?

Recorded after testing a single development block at seed 127 using search. The development example yielded 395 changed intentions in 1,889 decisions when only planning depth differed. This plan precedes the new comparisons on held-out seeds and the two neural pilots. All labels and reference behavior are synthetic.

## Controlled decision test

Use 64 new blocks starting at 62,000 with stride 100,003 on the original 18-gate course for 75 seconds. Check all three course IDs per block for overlap with previous training, validation and test sets. Hold search, the original neural weights, the mixed weights and the reactive rule fixed. Record six search paths per block and contrast, one of each skill for each profile. Replay the state immediately before each command. For a given state, vary the preference vector, keeping observation, skill, controller type, assignment, simulated disturbances and course fixed. A state can come from either path. Count every decision on each path. Do not interpret the resulting counts as independent.

**Primary challenge comparison.** Set precision to 90, discovery to 70, retry tolerance to 80 and both unused traits to 50. Change planning from 20 to 90. This combination was absent from training. **Reference comparison.** Repeat with the default precision and explorer templates. Both were used in training. Neither cohort represents a measured human population.

Measure whether the predicted pair of intended commands matches search **in the correct order, conditional on the two search commands differing**. The primary comparison is the difference in this percentage between the mixed and original networks on the challenge pair. Report the paired 95% percentile range from 2,000 bootstrap samples of whole seed blocks. Report the conditional result by skill, the swapped order control, overall command accuracy, the frequency of predicted differences when search agrees, and the fraction of search differences identified regardless of direction. A profile-blind policy necessarily gets zero ordered matches on differing commands.

Repeat for the decision to seek a crystal on the first observation with that reward still available on each approach, including retries. Preserve both changed and unchanged cases. Change only social and story settings as a negative control. The response must stay identical on both targets. Do not use outcome or agreement with a particular policy to infer which experience anyone would enjoy.

## What this can answer

High action accuracy on many identical choices may conceal weak sensitivity to the preference being tested. This experiment measures that distinction on the teacher's state distribution. The novel mix and the default mix differ in more than familiarity. Interpret a gap as a diagnostic. Separately evaluate any proposed improvement on fresh data. Keep all results even when the reactive rule or an earlier network wins.
