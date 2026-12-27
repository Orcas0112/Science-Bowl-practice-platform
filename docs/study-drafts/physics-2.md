# Physics draft, part 2 of 4: Momentum, energy and rotation

Draft for review. The app does not use it. Lessons read on 2026-12-27. Made from `physics.json` by `node scripts/study-draft-review.mjs physics`.

10 concepts, 39 questions.

## What to check

1. Does each question really test the concept it is under, and not only mention it?
2. Open the lesson. Does the named part teach that concept, for free, at a level a middle school student can follow?
3. Is the focus sentence correct, and would it help a student who just missed one of these questions?
4. Look at the questions left out at the end. Should any of them be in?

Please answer per concept: agree, change (say what), or remove. Please report only, and do not edit the files.

## 19. Momentum is mass times velocity

- **Focus sentence:** Multiply the mass in kilograms by the velocity in meters per second, which gives kilogram-meters per second, the same as newton-seconds.
- **Lesson:** [Momentum](https://www.physicsclassroom.com/tutorial/momentum-collisions-and-explosions/impulse-momentum-change/momentum), The Physics Classroom. Level: high school, plain language. Type: web page with practice.
- **Where to look:** The first part with p = m × v, then "The Momentum Equation as a Guide to Thinking".

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S12-R01-TU23 | Toss-up | In kilogram-meters per second, what is the momentum of a 20- kilogram cart traveling at 3 meters per second? | 60 | Direct |
| S11-R15-B22 | Bonus | What is the momentum, in newton-seconds, of a 30-gram body moving at 6 meters per second? | 0.18 (accept: 9/50) | Grams must be changed to kilograms. |
| S13-R01-B23 | Bonus | Rank the following three objects in terms of increasing momentum: 1) A one-ton car traveling at 10 meters per second; 2) A one-and-a-half-ton car traveling at 10 meters per second; 3) A one-ton car traveling at 20 meters per second. | 1, 2, 3 | Direct |
| S14-R04-B17 | Bonus | You drop a 100-gram ball from a height of 50 centimeters, and then you drop a 1-kilogram brick from a height of 2 meters. Just before each hit the ground, the brick had how many times the momentum of the ball? | 20 | The speeds after falling must be found first. |
| S14-R17-B08 | Bonus | In SI base units, what is the momentum of a 30-kilogram boulder traveling at 4 meters per second? | 120 (accept: 120 kilogram-meters per second) | Direct |

## 20. Impulse is force times time and equals the change in momentum

- **Focus sentence:** Impulse is force times time, or the area under a force-time graph, and it equals the change in momentum, so force is how fast momentum changes.
- **Lesson:** [Momentum Change and Impulse Connection](https://www.physicsclassroom.com/tutorial/momentum-collisions-and-explosions/impulse-momentum-change/momentum-and-impulse-connection), The Physics Classroom. Level: high school, plain language. Type: web page with practice.
- **Where to look:** "Impulse", where F × t = m × Δv is explained in words.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S11-R10-TU17 | Toss-up | When graphing force versus time, what physical quantity can be determined from the area underneath the curve? | Impulse | The area under a force-time graph is force times time. |
| S15-R09-TU01 | Toss-up | The product of force on an object and the time interval over which that force is applied results in what physical quantity? | Impulse | Direct |
| S16-R07-TU05 | Toss-up | Which of the following physical quantities is equal to the rate of change of momentum? W) Energy X) Acceleration Y) Force Z) Torque [tork] | Y) Force | Direct |
| S12-R01-B23 | Bonus | Aside from momentum, what other general physical quantity can be expressed with the units of kilogram-meters per second? | Impulse | Direct |

## 21. Recoil: two objects pushed apart get equal and opposite momentum

- **Focus sentence:** When two objects at rest push apart, they get equal and opposite momentum, so the heavier one moves more slowly.
- **Lesson:** [Momentum Conservation in Explosions](https://www.physicsclassroom.com/tutorial/momentum-collisions-and-explosions/momentum-conservation/momentum-conservation-in-explosions), The Physics Classroom. Level: high school, plain language. Type: web page with practice.
- **Where to look:** The cannon and tennis ball at the start of the page.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S12-R08-TU01 | Toss-up | The backwards recoil of firing an air-rifle is best attributable to the conservation of what quantity? | Momentum | Direct |
| S13-R03-TU13 | Toss-up | The recoil that follows from the firing of a gun is a direct result of the conservation of what quantity? | Momentum (accept: linear momentum) | Direct |
| S13-R17-TU09 | Toss-up | Suppose a basketball is thrown upward by a student standing on Earth, with a velocity of 10 meters per second. Which of the following must also be TRUE at this instant? W) Earth recoils at 10 meters per second downward X) Earth recoils at 10 meters per second upward Y) Earth recoils at an imperceptibly slow speed downward Z) Earth recoils at an imperceptibly slow speed upward | Y) Earth recoils at an imperceptibly slow speed downward | Direct |

## 22. Total momentum is the same before and after a collision

- **Focus sentence:** Add mass times velocity for everything before the crash, with a minus sign for the opposite direction, and set it equal to the total afterward.
- **Lesson:** [Using Equations as a "Recipe" for Algebraic Problem-Solving](https://www.physicsclassroom.com/tutorial/momentum-collisions-and-explosions/momentum-conservation/using-equations-as-a-recipe-for-algebraic-problem), The Physics Classroom. Level: high school, plain language. Type: web page with practice.
- **Where to look:** Examples 1 and 2 (objects that move on together) and Example 3 (objects that do not).

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S11-R16-B03 | Bonus | In meters per second and to one significant figure, what will be the magnitude of the final velocity when a 1000-kilogram mass traveling at 20 meters per second collides perfectly inelastically [in-ee- LASS-tik-lee] with a stationary mass of 3000 kilograms? | 5 | Direct |
| S13-R05-B19 | Bonus | A 100-gram arrow completely pierces through a 1-kilogram target and leaves with half of its original speed. If the target is now moving at 1.5 meters per second, then in meters per second, what was the original speed of the arrow? | 30 | The objects do not stick together, and grams must be changed to kilograms. |
| S13-R12-B08 | Bonus | Suppose that a 50-kilogram cart and a 70-kilogram cart, both traveling at 5 meters per second in opposite directions, collide and stick together. In meters per second with one significant figure, what is the speed of the final composite object? | 0.8 | The carts move in opposite directions, so one momentum is negative. |
| S16-R09-B05 | Bonus | A 500-kilogram boxcar is traveling with an initial speed v when it collides with a 1500-kilogram cart that is at rest. If the boxcar and the cart stick together after the collision, then, in terms of v, what is the final speed of the system? | v/4 (accept: (1/4)v, 0.25v) | Direct |

## 23. Elastic collisions keep kinetic energy, inelastic ones do not

- **Focus sentence:** Every collision keeps momentum and total energy, but only an elastic one keeps kinetic energy, and objects that stick together are perfectly inelastic.
- **Lesson:** [8.3 Elastic and Inelastic Collisions](https://openstax.org/books/physics/pages/8-3-elastic-and-inelastic-collisions), OpenStax Physics. Level: high school. Type: textbook section.
- **Where to look:** "Elastic and Inelastic Collisions", the two definitions.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S11-R07-TU20 | Toss-up | A brick sliding on a frictionless surface collides with a second stationary object. After the collision both objects move off with the same velocity. This is known as what type of collision? | Inelastic | Direct |
| S12-R13-TU03 | Toss-up | For an inelastic collision, identify all of the following three quantities that are conserved: 1) Momentum; 2) Kinetic energy; 3) Total energy. | 1 and 3 | Direct |
| S11-R06-B05 | Bonus | A 2-pound ball traveling to the right collides elastically [ee-LASS-tik-lee] with a stationary 1-pound ball. Which of the following is most likely to occur as a result of the collision? W) The 2-pound ball will travel to the left while the 1-pound ball will travel to the right X) The 1-pound ball and the 2-pound ball will move to the right at the same speed Y) The 1-pound ball and the 2-pound ball will move to the right at different speeds Z) The 1-pound ball will move to the right while the 2-pound ball remains stationary | Y) The 1-pound ball and the 2-pound ball will move to the right at different speeds | The student must work out what both balls do. |
| S12-R16-B02 | Bonus | A 4-kilogram block moving at 3 meters per second collides elastically with a 2-kilogram block at rest. In meters per second, what is the final velocity of the lighter block? | 4 | Needs both conservation laws together. |

## 24. Mechanical advantage of simple machines

- **Focus sentence:** Mechanical advantage is output force divided by input force, wheel radius divided by axle radius, or the number of rope sections holding a pulley's load.
- **Lesson:** [9.3 Simple Machines](https://openstax.org/books/physics/pages/9-3-simple-machines), OpenStax Physics. Level: high school. Type: textbook section.
- **Where to look:** The lever, wheel and axle, and pulley paragraphs, with a formula for each.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S11-R06-TU16 | Toss-up | If the radius of a wheel is 6 centimeters and the radius of the axle is 2 centimeters, what is the mechanical advantage? W) 3 X) 4 Y) 6 Z) 12 | W) 3 | Direct |
| S11-R06-TU18 | Toss-up | You place a 10-pound weight on one end of a see-saw and find that it takes a 30-pound weight on the other end to exactly balance the see-saw. What is the mechanical advantage of the see-saw if used as a lever from the side with the 10-pound weight? | 3 (accept: 3 to 1) | Direct |
| S14-R06-TU20 | Toss-up | What is the mechanical advantage of a simple machine designed such that for an input force of 24 newtons, it provides an output force of 120 newtons? | 5 | Direct |
| S13-R05-B11 | Bonus | What is the mechanical advantage of a pulley system containing 5 rope segments pulling on the load? | 5 | Direct |
| S14-R15-B15 | Bonus | All movable pulley systems that consist of only a single pulley have a mechanical advantage of what value? | 2 | Direct |

## 25. A lever balances when force times distance is equal on both sides

- **Focus sentence:** Multiply each weight by its distance from the balance point, and set the two sides equal, with an even stick's own weight acting at its middle.
- **Lesson:** [Equilibrium](https://www.physicsclassroom.com/tutorial/rotation-and-balance/rotational-dynamics/equilibrium), The Physics Classroom. Level: high school, plain language. Type: web page with practice.
- **Where to look:** "Conditions for Equilibrium", then questions 1 (a balanced meterstick) and 3 under "Check Your Understanding".

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S11-R07-B06 | Bonus | A 25-kilogram load is placed on a beam 1 meter from the fulcrum. How far away from the fulcrum, in meters, must a 5-kilogram mass be placed to keep the system in equilibrium? | 5 | Direct |
| S11-R13-B18 | Bonus | Two children sit on opposite sides of a teeter-totter. If one child has mass 30 kilograms and sits 2.5 meters away from the fulcrum, how far away, in meters, must the other child, who has mass 25 kilograms, sit from the fulcrum to keep the teeter-totter balanced? | 3 | Direct |
| S13-R02-B22 | Bonus | A meter stick has a mass of 1-kilogram that is uniformly distributed through the stick. Margaret ties a 1-kilogram rock to one end of the stick. In centimeters, at what distance from the rock is the center of mass of the system? | 25 | The stick's own mass acts at its middle. |

## 26. Gravitational potential energy: mass × 9.8 × height

- **Focus sentence:** Gravitational potential energy in joules is mass in kilograms times 9.8 times height in meters, so twice the mass or twice the height gives twice the energy.
- **Lesson:** [Potential Energy](https://www.physicsclassroom.com/tutorial/work-and-energy/forms-of-energy/potential-energy), The Physics Classroom. Level: high school, plain language. Type: web page with practice.
- **Where to look:** "Gravitational Potential Energy", with PE = m × g × h.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S14-R15-TU01 | Toss-up | When you lift up a tennis ball from the ground and hold it high into the air, it is said to have gained what type of energy? | Potential (accept: gravitational potential) | Direct |
| S16-R02-TU14 | Toss-up | If the mass of an object is doubled, by what factor is its gravitational potential energy multiplied? W) 1/4 X) 1/2 Y) 2 Z) 4 | Y) 2 | Direct |
| S11-R06-B18 | Bonus | You throw a ball into the air. What type of energy is at a maximum when the ball reaches its highest point? | Potential (accept: Gravitational potential) | Direct |
| S13-R10-B10 | Bonus | If a 50-kilogram person expends 1000 joules of energy climbing up stairs, then to the nearest meter, what is the maximum theoretical height the person could climb? | 2 | Works backward from the energy to the height. |

## 27. Power is work divided by time

- **Focus sentence:** Divide the work or energy in joules by the time in seconds to get watts.
- **Lesson:** [Power](https://www.physicsclassroom.com/tutorial/work-and-energy/forms-of-energy/power), The Physics Classroom. Level: high school, plain language. Type: web page with practice.
- **Where to look:** The first part: Power = Work ÷ time, and a watt is a joule per second.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S12-R15-TU04 | Toss-up | What SI unit is equivalent to one joule divided by one watt? | Second | Direct |
| S11-R04-B13 | Bonus | What is the SI derived unit used to express power? W) Joule [jool] X) Erg Y) Watt Z) Newton | Y) Watt | Direct |
| S13-R07-B23 | Bonus | A forklift lifted a 450-newton mass 8 meters up into the air over the course of 6 seconds. How much power, in watts, did it deliver over this time period? | 600 | The work must be found first (force times distance). |

## 28. Torque changes angular momentum

- **Focus sentence:** Torque tells how fast angular momentum changes, so a spinning object keeps its angular momentum unless an outside torque acts on it.
- **Lesson:** [Angular Momentum and Angular Impulse](https://www.physicsclassroom.com/tutorial/rotation-and-balance/angular-momentum/angular-momentum-and-angular-impulse), The Physics Classroom. Level: high school, plain language. Type: web page with practice.
- **Where to look:** "Angular Impulse": torque times time equals the change in angular momentum. Skip the examples.

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
| S13-R16-TU05 | Toss-up | What is the name of the quantity that must be applied to a system to change its angular momentum? | Torque | Direct |
| S15-R01-TU11 | Toss-up | While Newton's first law deals with linear motion, spinning objects also have a tendency to remain spinning in the absence of external torques [torks]. This is due to the conservation of what quantity? | Angular momentum (accept: rotational momentum, moment of momentum) | Direct |
| S14-R05-B13 | Bonus | The net torque [tork] on an object describes the rate of change of what quantity over time? | Angular momentum | Direct |
| S16-R08-B18 | Bonus | Which of the following quantities has the same units as angular momentum per time? W) Force X) Angular velocity Y) Moment of inertia Z) Torque | Z) Torque | Compares units. |

## Near misses left out

| Question | Kind | Text | Answer | Why it is out |
|---|---|---|---|---|
| S11-R15-B14 | Bonus | A 10-pound mass and a 100-pound mass are coupled by a compressed massless spring and rest motionless on a frictionless surface. After the spring is released you measure the speed of the 100-pound weight to be 1 foot per second. What would you measure as the speed, in feet per second, of the center of mass of the 10-pound and 100-pound system? | 0 | About the center of mass staying still. Only 2 questions share that idea. |
| S16-R08-TU12 | Toss-up | A 80-kilogram man is standing on the left end of a 200-kilogram rowboat, which is floating in calm water. He then walks 1 meter to the other side of the rowboat. To the nearest centimeter, by what distance does the center of mass of the man and rowboat move while the man walks? | 0 | About the center of mass staying still. Only 2 questions share that idea. |
| S15-R04-TU08 | Toss-up | David has two ramps with the same height but at different angles to the horizontal. He places identical marbles at the tops of the ramps and allows them to roll down. Which of the following quantities will be the same for the two marbles? W) Time taken to roll down the ramp X) Velocity at the bottom of the ramp Y) Acceleration along the ramp Z) Position along the ramp after one second | X) Velocity at the bottom of the ramp | Needs energy to change from potential to kinetic. |
| S11-R12-TU14 | Toss-up | In mechanics, what name is given to the useful quantity that is equal to the sum of the kinetic energy and the potential energy of an object? | Total energy (accept: Mechanical energy, Total mechanical energy) | About total mechanical energy. |
| S12-R08-B23 | Bonus | Identify all of the following three statements that are true of work and machines: 1) Power is a measure of the rate at which work is done; 2) A wedge is a combination of inclined planes; 3) Mechanical advantage is always greater than or equal to one. | 1 and 2 | Three different ideas in one question. |
| S12-R02-TU13 | Toss-up | For a machine, what is the term for the percentage of the input energy that can be used for output work? | Efficiency | About efficiency. |
| S13-R16-B20 | Bonus | To the nearest whole radian per second, what is the angular speed of an object that makes a complete uniform circular revolution every second? | 6 | About angular speed. The questions on spinning motion each need another formula. |
| S14-R09-B04 | Bonus | A torque [tork] applied by the brakes on a bicycle wheel that was initially spinning at 6 radians per second causes it to spin to a halt in a half of a second. To the nearest revolution per second squared, what was the magnitude of the angular acceleration of the wheel in this time? | 2 | About angular acceleration. |
| S16-R05-B14 | Bonus | Vince is standing halfway between the center and the outer edge of a merry-go-round, while Jan is standing at the outer edge. By what factor must Vince’s tangential speed be multiplied to get Jan’s tangential speed? | 2 | About angular and tangential speed. |
| S14-R11-TU18 | Toss-up | Angular momentum can be expressed in which of the following combinations of SI units? W) Kilogram meters per second X) Kilogram meters squared per second Y) Kilogram seconds Z) Kilograms per meter second | X) Kilogram meters squared per second | Only asks for the unit of angular momentum. |
