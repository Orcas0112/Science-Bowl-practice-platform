# Energy draft, part 3 of 3: Batteries and machine learning

Draft for review. The app does not use it. Lessons read on 2026-12-27. Made from `energy.json` by `node scripts/study-draft-review.mjs energy`.

5 concepts, 16 questions.

## What to check

1. Does each question really test the concept it is under, and not only mention it?
2. Open the lesson. Does the named part teach that concept, for free, at a level a middle school student can follow?
3. Is the focus sentence correct, and would it help a student who just missed one of these questions?
4. Look at the questions left out at the end. Should any of them be in?

Please answer per concept: agree, change (say what), or remove. Please report only, and do not edit the files.

## 16. Dry cells and rechargeable batteries

- **Focus sentence:** Zinc-carbon and alkaline dry cells have a zinc anode, use manganese oxide at the cathode and usually cannot be recharged, while nickel-cadmium, nickel-metal hydride and lithium-ion batteries can be recharged.
- **Lesson:** [17.5 Batteries and Fuel Cells](https://openstax.org/books/chemistry-2e/pages/17-5-batteries-and-fuel-cells), OpenStax Chemistry 2e. Level: first-year college, some equations. Type: textbook section.
- **Where to look:** "Single-Use Batteries" and "Rechargeable (Secondary) Batteries". You can skip the equations.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S11-R10-B10 | Bonus | What are the chemical compounds used as the anode [ANN-ode] and cathode [CATH-ode], respectively, of a standard alkaline AA battery? | Anode: zinc; cathode: manganese oxide (accept: zinc and manganese oxide, in that order) | The lesson calls the graphite rod the cathode of a zinc-carbon cell; manganese oxide is what reacts there. |
| S12-R09-B17 | Bonus | In a Leclanche [lah-KLAN-shay] zinc-carbon battery, an oxide of what transition metal reacts at the positive electrode? | Manganese | A Leclanché cell is a zinc-carbon dry cell. |
| S12-R16-B12 | Bonus | Identify all of the following three terms that apply to a Leclanche [lah- KLAN-shay] zinc-carbon battery: 1) Secondary cell; 2) Dry cell; 3) Rechargeable. | 2 | A cell that cannot be recharged is a primary cell, not a secondary cell. |
| S12-R09-B12 | Bonus | Identify all of the following three types of batteries that are rechargeable: 1) Alkaline; 2) Nickel-cadmium; 3) Nickel-hydride. | 2 and 3 | The lesson covers nickel-cadmium but not nickel-metal hydride. |

## 17. Lithium-ion batteries in cars and electronics

- **Focus sentence:** Most electric cars, phones and laptops use lithium-ion batteries, because lithium-ion batteries store a lot of energy for their weight.
- **Lesson:** [Batteries for Electric Vehicles](https://afdc.energy.gov/vehicles/electric-batteries), U.S. Department of Energy. Level: general readers. Type: short web page.
- **Where to look:** "Lithium-Ion Batteries".

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S11-R02-B01 | Bonus | Most of today's plug-in hybrid and all-electric vehicles incorporate a common battery. This battery is also onboard the Boeing 787 Dreamliner. What type is this battery? W) Lithium-ion X) Lead-acid Y) Nickel-metal hydride Z) Nickel cadmium | W) Lithium-ion | Direct |
| S13-R09-B03 | Bonus | Scientists at Idaho National Lab are developing new methods to quickly charge electric vehicles. What type of battery, the most common used in modern electric vehicles, is being charged? | Lithium-ion (accept: Li-ion, LIB) | Direct |
| S16-R01-B10 | Bonus | Pacific Northwest National Lab scientists are utilizing magnetic nanoparticles to extract a metal from brine water. What is this valuable, lightweight metal, known for its use in modern battery technology? | Lithium | The question asks for the metal in the battery, lithium. |

## 18. What lithium-ion batteries are made of

- **Focus sentence:** Lithium-ion batteries usually have a graphite (carbon) anode, and many have cobalt in the cathode, which scientists want to replace because cobalt is expensive.
- **Lesson:** [Exploring next-generation battery technologies: Q&A with Eungje Lee](https://www.anl.gov/access/article/exploring-nextgeneration-battery-technologies-qa-with-eungje-lee), Argonne National Laboratory. Level: high school and up. Type: interview.
- **Where to look:** The answer to the first question, "Current lithium-ion batteries have made significant progress". It names the electrode materials and the ones that cost the most.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S12-R10-TU07 | Toss-up | Researchers at the Pacific Northwest National Laboratory are working to make longer-lasting lithium batteries by using silicon as an electrode. The electrodes of lithium-ion batteries are typically made of what material? | Graphite (accept: carbon) | Direct |
| S15-R08-TU14 | Toss-up | Scientists at Argonne National Lab are developing lithium-ion battery cathodes that contain manganese instead of what element found in vitamin B12? | Cobalt | Vitamin B12 contains cobalt. |
| S15-R06-B06 | Bonus | Scientists at Argonne National Lab are developing lithium-ion batteries that do not contain cobalt. Identify all of the following three features that are advantages of these batteries: 1) Higher energy density; 2) Cheaper raw materials; 3) They are primary cells. | 2 | Cobalt-free does not mean more energy, and a primary cell is one that cannot be recharged. |

## 19. Sodium-ion batteries

- **Focus sentence:** Sodium-ion batteries use cheaper materials than lithium-ion batteries and often a carbon anode, but they store less energy, and like lithium-ion batteries they lose capacity as they are used and recharged.
- **Lesson:** [Exploring next-generation battery technologies: Q&A with Eungje Lee](https://www.anl.gov/access/article/exploring-nextgeneration-battery-technologies-qa-with-eungje-lee), Argonne National Laboratory. Level: high school and up. Type: interview.
- **Where to look:** The answer to "What advantages do sodium-ion batteries offer over traditional lithium-ion batteries". It covers cost, the anode, energy density and lost capacity.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S12-R13-TU14 | Toss-up | Researchers at Brookhaven National Lab are developing sodium-ion batteries as a potential replacement for lithium-ion batteries. However, like lithium-ion batteries, they lose capacity over hundreds of charge cycles. Which of the following best explains the reason for loss in capacity? W) Sodium ions get oxidized to sodium metal over time X) Sodium ions escape the battery enclosure during recharging Y) Irreversible side reactions occur slowly over time Z) Sodium ions get reduced to sodium metal over time | Y) Irreversible side reactions occur slowly over time | The lesson says capacity is lost during charging cycles; side reactions are one cause. |
| S15-R07-TU15 | Toss-up | Scientists at Pacific Northwest National Lab are developing sodium-ion batteries. Identify all of the following three statements that are true of these batteries: 1) Relative to lithium-ion batteries, they have a lower cost of raw materials; 2) Relative to lead-acid batteries, they have a high energy density; 3) Relative to lithium-ion batteries, they are much more efficient. | 1, 2 | The lesson does not compare them with lead-acid batteries, which store less energy, or compare efficiency, which is about the same as for lithium-ion. |
| S15-R03-B01 | Bonus | Scientists at Pacific Northwest National Lab are developing sodium-ion batteries. What element is the anode in this battery made of? | Carbon | Direct |

## 20. Machine learning and neural networks

- **Focus sentence:** In machine learning a computer learns from examples, which people label first in supervised learning, and deep learning does this with a neural network, many connected units in layers.
- **Lesson:** [Explained: Neural networks](https://news.mit.edu/2017/explained-neural-networks-deep-learning-0414), MIT News. Level: high school and up. Type: web article.
- **Where to look:** The first half, up to the history of neural networks. It covers deep learning, labeled examples and connected nodes.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S15-R10-TU07 | Toss-up | Scientists supported by the Department of Energy are using supervised learning to classify genetic data. “Supervised learning,” in this case, means which of the following? W) A researcher must classify the training data, which the model then learns X) A researcher must watch the model as it is classifying the data Y) There is no distinction between training and hold-out data Z) The hold-out data is gathered under supervision | W) A researcher must classify the training data, which the model then learns | The lesson says people label the examples first but does not use the word supervised. |
| S14-R15-B05 | Bonus | Lawrence Berkeley National Lab is utilizing deep learning techniques to analyze health records. Deep learning is a type of which of the following? W) Machine learning technique X) Study technique Y) Statistical significance test Z) An algorithm for p-hacking | W) Machine learning technique | Direct |
| S16-R05-B06 | Bonus | Scientists at Oak Ridge National Lab are developing new methods to train statistical learning systems that are based on a collection of connected units that transmit signals to one another. What is the general term for this system? | Neural network (accept: artificial neural networks) | Direct |

## Near misses left out

| Question | Kind | Text | Answer | Why it is out |
|---|---|---|---|---|
| S12-R09-TU12 | Toss-up | Scientists at Oak Ridge National Lab are developing the next generation of lithium ion batteries. Identify all of the following three statements that are TRUE of these batteries: 1) They are rechargeable; 2) They use intercalation reactions; 3) The lithium ions are the charge carriers. | All (accept: 1, 2, and 3) | One statement is about intercalation, which the lesson does not cover. |
| S12-R04-B12 | Bonus | Researchers at Lawrence Berkeley National Lab have been studying dendrite formation, a process that limits rechargeable battery life, in next-generation lithium manganese nickel oxide cathodes. These dendrites are primarily composed of what element? | Lithium | Tests dendrites, which the lesson does not cover. |
| S12-R17-TU11 | Toss-up | DOE scientists are studying nanowires as a potential high-surface area conductor in lithium-ion batteries. The high surface area makes these materials most suitable for what part of the battery? W) Cathode X) Cladding Y) Salt bridge Z) Electrolyte | W) Cathode | Tests surface area, and the bank notes that nanowires are also used for the anode. |
| S14-R02-TU16 | Toss-up | Scientists at Lawrence Berkeley National Lab are using deep learning systems with transfer learning, where a network trained for one purpose is adapted for use in a similar purpose. Suppose we train a network to recognize the handwritten letter S. This network can be most easily transferred to recognize what handwritten number? | 5 | Tests transfer learning, which the lesson does not cover. |
