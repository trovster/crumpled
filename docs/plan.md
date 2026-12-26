# Crumpled

*Every dent tells a story.*

A single-car crash sandbox on Blackridge Pass. The player picks a line and a speed. There is no finish line or points bonus for damage. The reward is watching a particular impact change the vehicle and then inspecting it from any angle.

## One road

Start the 1972 Datsun 240K GT on the left lane. A straight run launches it from the ramp and back onto asphalt, with a final striped crash barrier. The right lane has an 18-metre washout with a 5-metre drop. Both lanes resume on the far side. Turn earlier to hit the pines on the uphill side or roll over the open edge on the downhill side. Leave space between the roadside markers so the driver can choose the drop.

## Build order and checks

1. Share dimensions between the rendered road and Rapier. Drive on four independently sprung wheels. Verify a straight run on each lane, braking, reverse, the rock slope and tree collisions at a fixed time step.
2. Use the position, direction and severity of contacts to deform a common vehicle cage. Keep creases and exposed metal through later hits. Shrink the collision envelope where the nose, tail or roof collapses. Remove wheel support when a wheel tears off. Give separated parts their own momentum and collisions.
3. Make the result readable. Include slow motion, an orbiting camera, a replay and an instant reset. Keep the road visible during play and the car visible during tumbles. Match the sound and debris to each impact.
4. Verify keyboard and touch controls, phone rotation, tablet layout, offline reload, icon and launch artwork. Recheck the model and its attribution before publication.

## Vehicle source

The requested [vecarz Datsun](https://sketchfab.com/3d-models/datsun-240k-gt1972-wwwvecarzcom-9bc1cb233e9344b68783d8071dec65c0) needs an authorised download. The initial procedural body uses the same car and separates the glazing, wheels, panels and trim. For the supplied mesh, align its axles and body to the same metre-scale coordinates, separate moving parts, and test deformation at seams before replacing the procedural geometry. Keep a single playable vehicle.

## Simulation limits

This is an interactive approximation for a browser. A rigid chassis carries crushable zones. Suspension, tyre grip and part failure are tuned for the course. Damage percentages describe the game model. They have no vehicle safety interpretation.
