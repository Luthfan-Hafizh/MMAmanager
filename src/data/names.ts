// The names of the people the world makes up, country by country. A country's names come from one
// tradition or several, by how common each is among its fighters: an Indonesian may be Javanese,
// Sundanese, Batak, Balinese or from the Moluccas, and first and last name come from the same one.
// Which list a country uses is in data/countries.ts (`names`). Spaces inside a name are written as
// underscores. A name that belongs to one famous fighter is left out: Rodtang is Rodtang.

import type { Rng } from "../core/rng";
import type { Sex } from "./divisions";

interface Pool {
  m: string[];
  f: string[];
  l: string[];
}
/** Traditions and their shares. */
type Mix = [number, Pool][];

const words = (s: string): string[] => s.split(" ").filter(Boolean).map((x) => x.replace(/_/g, " "));
const P = (m: string, f: string, l: string): Pool => ({ m: words(m), f: words(f), l: words(l) });

// ---------- the English-speaking world ----------

const EN_M =
  "Aaron Adam Alex Andy Austin Ben Billy Blake Brad Brandon Brett Bryce Caleb Callum Cameron Chad Charlie Chris Cody Cole Connor Corey Craig Dale Damon Dan Darren Dean Derek Devin Dominic Dustin Dylan Eli Elliot Eric Ethan Evan Garrett Gavin George Glenn Grant Greg Harrison Harry Henry Hunter Ian Isaac Jack Jacob Jake James Jared Jason Jayden Jeremy Jesse Joe Joel John Jordan Josh Justin Keith Kevin Kurt Kyle Lance Lee Leo Levi Lewis Liam Logan Louis Luke Mark Mason Matt Max Michael Mitch Nate Nathan Neil Nick Noah Oliver Oscar Owen Patrick Paul Pete Phil Reece Riley Rob Ross Ryan Sam Scott Sean Shane Simon Spencer Steve Taylor Theo Tim Toby Tom Tony Travis Trent Trevor Troy Tyler Vince Warren Will Zac Zane";
const EN_F =
  "Abby Alexis Alice Alison Amanda Amber Amy Andrea Angela Anna Ashley Bethany Brianna Brittany Brooke Caitlin Carly Casey Cassie Charlotte Chelsea Chloe Claire Courtney Crystal Daisy Danielle Eleanor Ellie Emily Emma Erica Erin Faith Georgia Grace Hannah Harriet Haley Heather Holly Jackie Jade Jamie Jasmine Jenna Jenny Jess Jodie Julia Kate Katie Kayla Kelly Kelsey Kim Kirsty Laura Lauren Leah Lily Lindsay Lisa Lucy Mackenzie Madison Megan Melissa Mia Michelle Molly Morgan Natalie Nicole Olivia Paige Rachel Rebecca Rose Ruby Sadie Samantha Sarah Shannon Sophie Stacey Stephanie Summer Tara Tessa Tiffany Tori Vanessa Zoe";
const EN_L =
  "Adams Allen Anderson Andrews Armstrong Arnold Austin Bailey Baker Ball Banks Barker Barnes Barrett Bates Bell Bennett Berry Bishop Black Blackwell Blake Bolton Booth Bowen Bradley Brooks Brown Bryant Burgess Burke Burns Burton Butler Campbell Carpenter Carr Carter Chambers Chapman Clark Clarke Cole Coleman Collins Cook Cooper Cox Crawford Cross Curtis Daniels Davidson Davies Davis Dawson Day Dean Dixon Douglas Doyle Drake Duncan Dunn Edwards Elliott Ellis Evans Ferguson Fields Fisher Fletcher Ford Foster Fowler Fox Francis Franklin Freeman French Fuller Gardner George Gibson Gilbert Goodwin Gordon Graham Grant Graves Gray Green Greene Griffin Hall Hamilton Hansen Hardy Harper Harris Harrison Hart Harvey Hawkins Hayes Henderson Henry Hicks Higgins Hill Holland Holmes Holt Hopkins Howard Hudson Hughes Hunt Hunter Jackson Jacobs James Jenkins Jennings Johnson Johnston Jones Jordan Joyce Kelley Kemp Kennedy King Knight Lane Lawrence Lawson Leonard Lewis Little Long Lowe Lucas Mann Marsh Marshall Martin Mason Matthews Maxwell May Meyer Miles Miller Mills Mitchell Moore Morgan Morris Morrison Moss Murphy Myers Nash Neal Nelson Newman Newton Nichols Nolan Norman Norris Norton Oliver Osborne Owens Page Palmer Parker Parsons Patterson Payne Pearson Perkins Perry Peters Phillips Pierce Porter Potter Powell Price Quinn Ramsey Randall Ray Reed Reeves Reid Reynolds Rhodes Rice Richards Richardson Riley Roberts Robertson Robinson Rogers Rose Ross Russell Ryan Sanders Saunders Scott Sharp Shaw Shepherd Simmons Simon Simpson Slater Smith Spencer Stanley Steele Stephens Stevens Stewart Stone Sullivan Sutton Swift Tate Taylor Terry Thomas Thompson Thornton Todd Townsend Tucker Turner Tyler Vaughn Wade Walker Wallace Walsh Walters Walton Ward Warner Warren Watkins Watson Watts Weaver Webb Webster Welch Wells West Wheeler White Wilcox Wilkins Williams Williamson Willis Wilson Winters Wood Woods Wright Wyatt Yates York Young";
const US: Pool = P(
  `${EN_M} Beau Bo Brady Brock Bryson Chance Chase Clay Clint Colby Colt Colton Cooper Dalton Dawson Derrick Drew Dwight Easton Gage Grady Grayson Holden Hudson Jace Jasper Jimmy Kaden Kellen Kip Landon Marty Merrill Parker Preston Randy Reid Ricky Rodney Rowdy Rusty Seth Skyler Tanner Trace Tucker Tyson Walker Wes Weston Wyatt Zach`,
  `${EN_F} Autumn Bailey Brandy Brynn Cheyenne Cora Delaney Harley Jaclyn Jolene Kendra Kylie Lacey Macy Mallory Marissa Mckenna Peyton Raelynn Savannah Shelby Sierra Skylar Sydney Tatum Whitney`,
  `${EN_L} Abernathy Adkins Atwood Barlow Baxter Beasley Becker Blackburn Bowman Boyd Brewer Briggs Buckner Bullock Cagle Caldwell Callahan Cannon Carlson Christensen Clayton Combs Conrad Conway Cooley Crane Crockett Crosby Dalton Decker Dempsey Dillard Dodson Donaldson Dorsey Dotson Durham Eaton Erickson Farmer Finley Fleming Flynn Fritz Garner Gates Gentry Gibbs Glover Goodman Greer Grimes Hale Haley Hancock Hanson Hardin Harmon Hatfield Haynes Hendricks Hess Hickman Hinton Hobbs Hoffman Hogan Holcomb Hollis Hoover House Houston Howell Hubbard Huff Humphrey Hurst Ingram Jarvis Keller Kirby Kirk Klein Koch Lambert Larson Lockhart Logan Mahoney Massey Mayfield McBride McCall McCoy McDaniel McDowell McFarland McKee McKinney Middleton Monroe Mooney Mullins Nixon Olson Orr Padgett Parrish Patton Pickett Pittman Pratt Pruitt Rasmussen Riggs Rollins Roth Rowe Rutledge Sawyer Schaefer Schmidt Schneider Schroeder Schultz Schwartz Sellers Sexton Shelton Sherman Shields Skaggs Skinner Sloan Snyder Sparks Stafford Stein Stokes Stroud Swanson Sweeney Talley Tanner Thorpe Tillman Trujillo Vance Vogel Wagner Waller Weber Weiss Wiley Winkler Wolfe Woodard Wooten Workman Zimmerman`
);
const US_BLACK: Pool = P(
  "Alonzo Andre Antoine Antwan Cedric Clifford Curtis Damon Dante Darius Darnell Darryl Deandre Demetrius Deon Deshawn Desmond Devonte Dwayne Elijah Isaiah Jabari Jaleel Jalen Jamal Jamar Jaylen Jermaine Jerome Kareem Keenan Kendrick Lamar Lamont Lavar Leon Malik Marcus Marquis Maurice Myles Omar Quentin Quincy Rashad Reggie Rodney Roland Solomon Terrance Terrell Tevin Travon Tremaine Trevon Tyrell Tyrone Vernon Wendell Xavier Zaire",
  "Aaliyah Alicia Aliyah Amari Ayana Brianna Dominique Ebony Gabrielle Imani Jada Jaleesa Janelle Jasmine Kiana Kierra Latoya Latrice Monique Nia Raven Shanice Shaniqua Shantel Simone Tamika Tanisha Tiana Tiara Yolanda",
  "Ashford Baldwin Banks Battle Bolden Booker Boykin Bradford Broussard Brown Bryant Bynum Charles Childs Coleman Crockett Davis Dawkins Dorsey Dukes Easley Edmonds Fontenot Franklin Freeman Gaines Gamble Gibbs Gilmore Goodwin Grimes Hairston Hampton Hargrove Harris Hightower Holloway Ivory Jackson Jefferson Jenkins Johnson Jones Lockett Lofton Love Matthews McClain McGee McNeil Merriweather Mosley Moten Pettway Pinkney Pope Randolph Rawls Robinson Rollins Sampson Shaw Singletary Stallworth Strong Sykes Thigpen Thomas Thurman Tolliver Tubbs Vaughn Walker Washington Webster Whitaker Whitfield Wilkerson Williams Wilson Winfield Winston Womack Woodson"
);
const ENGLISH: Pool = P(
  `${EN_M} Alfie Archie Arthur Barney Bradley Danny Eddie Finley Freddie Gareth Gary Graham Harvey Jamie Jonny Kane Kieran Leon Marcus Martin Matty Ollie Perry Reuben Ronnie Shaun Stan Stephen Stuart Teddy Tommy Tyrone Wayne Zak`,
  `${EN_F} Abbie Bea Becky Ella Evie Florence Freya Gemma Hattie Hayley Imogen Isla Jemima Kerry Lola Lottie Maisie Millie Nell Phoebe Poppy Robyn Rosie Tilly`,
  `${EN_L} Acton Ainsworth Appleton Ashworth Atkinson Barlow Barton Beaumont Birch Bradshaw Bramley Broadbent Buckley Butterworth Chadwick Clough Crowther Dobson Eastwood Entwistle Fairclough Garside Greenhalgh Greenwood Haigh Halliwell Hargreaves Hartley Heaton Higginbotham Holden Hopkinson Horrocks Hulme Jarvis Kershaw Kirkham Lomas Marsden Metcalfe Naylor Nuttall Ogden Openshaw Ormerod Pickering Pickles Pilkington Prescott Radcliffe Ramsbottom Ratcliffe Rawlinson Rigby Rothwell Sanderson Schofield Shackleton Sharples Shuttleworth Stubbs Sutcliffe Tattersall Thackray Tomlinson Turnbull Unsworth Waddington Walmsley Whitehead Whitworth Widdowson Wilkinson Winterbottom Wolstenholme Womersley Wragg`
);
const SCOTTISH: Pool = P(
  "Alasdair Alistair Andrew Angus Blair Boyd Brodie Callum Cameron Colin Craig Darren David Douglas Duncan Euan Ewan Findlay Fraser Gavin Gordon Graeme Grant Gregor Greig Hamish Iain Jack Jamie Keir Kenny Kerr Lachlan Lewis Lyle Malcolm Murdo Murray Neil Niall Ramsay Robbie Ronan Rory Ross Ruaridh Russell Ryan Scott Stevie Stuart Struan",
  "Ailsa Aileen Catriona Eilidh Elspeth Fiona Heather Iona Isla Isobel Kirsten Kirsty Lorna Mairi Morag Morven Rhona Senga Shona Skye",
  "Abercrombie Aitken Allan Anderson Baird Barclay Bell Black Brown Buchan Burnett Burns Cameron Campbell Carmichael Clark Cochrane Craig Crawford Cunningham Davidson Dewar Donald Douglas Drummond Dunbar Duncan Dunlop Ferguson Findlay Forbes Forsyth Fraser Galbraith Geddes Gibson Gillespie Gordon Graham Grant Gray Guthrie Haggart Hamilton Hay Henderson Hunter Hutchison Innes Johnston Kennedy Kerr Kinnaird Laidlaw Laing Lamont Lennox Leslie Lindsay Lockhart Logan MacDonald MacKenzie MacLeod Mackay Marshall McAllister McArthur McCallum McCulloch McDonald McEwan McFarlane McGregor McInnes McIntosh McIntyre McKay McKenna McKinnon McLaren McLean McMillan McNeil McPherson McQueen Milne Mitchell Moffat Morrison Muir Munro Murdoch Murray Nairn Nicol Ogilvie Paterson Petrie Rankin Reid Rennie Robertson Ross Russell Scott Shearer Simpson Sinclair Stewart Sutherland Tennant Thomson Urquhart Wallace Watson Weir Wilson Young"
);
const WELSH: Pool = P(
  "Aled Alun Bryn Cai Carwyn Ceri Craig Dafydd Dai Dewi Dylan Elis Emyr Evan Gareth Geraint Gethin Gwilym Gwyn Harri Huw Iestyn Ieuan Ifan Ioan Iwan Jac Kyle Llew Lloyd Llyr Lyndon Macsen Mathew Morgan Osian Owain Owen Rhodri Rhydian Rhys Sion Steffan Tomos Trystan Tudur",
  "Angharad Bethan Branwen Bronwen Carys Catrin Ceri Cerys Delyth Efa Eleri Elin Elliw Ffion Glenys Gwen Gwenllian Heledd Lowri Mali Mari Megan Nerys Nia Rhian Seren Sian",
  "Bevan Beynon Bowen Cadwallader Davies Edwards Ellis Evans Francis Gethin Gough Griffiths Gwynne Harris Hopkins Howells Hughes Humphreys Hywel James Jenkins John Jones Lewis Llewellyn Lloyd Maddox Mathias Matthews Meredith Morgan Morris Nicholas Owen Parry Penry Phillips Powell Preece Price Pritchard Probert Prosser Pryce Pugh Rees Rhys Richards Roberts Roderick Rosser Rowlands Thomas Treharne Vaughan Walters Watkins Williams Wynne"
);
const IRISH: Pool = P(
  "Aaron Aidan Barry Brendan Cathal Cian Ciaran Cillian Colm Conall Cormac Daire Daithi Dara Darragh Declan Dermot Diarmuid Donal Donnacha Eamon Emmet Enda Eoghan Eoin Fergal Fergus Finbar Fionn Gerard Jack James John Karl Kevin Kieran Killian Liam Lorcan Mark Martin Michael Niall Odhran Oisin Oran Owen Padraig Patrick Paul Peter Ronan Rory Ruairi Seamus Sean Senan Shane Stephen Tadhg Tiernan Tomas",
  "Ailbhe Aine Aisling Aoife Brid Caoimhe Ciara Clodagh Deirdre Dervla Eabha Eimear Emer Fiadh Fionnuala Grainne Laoise Maeve Mairead Muireann Niamh Nuala Oonagh Orla Roisin Saoirse Shauna Sile Sinead Siobhan Sorcha Una",
  "Barry Boland Bolger Boyle Brady Breen Brennan Buckley Burke Burns Byrne Cahill Callaghan Carroll Casey Clancy Cleary Coffey Coleman Collins Conlon Connell Connolly Conroy Corcoran Costello Coughlan Coyle Crowley Cullen Curran Cusack Daly Delaney Dempsey Devine Devlin Dillon Doherty Dolan Donnelly Donovan Dooley Dowling Doyle Duffy Duggan Dunne Egan Fagan Fahy Fallon Farrell Finnegan Fitzgerald Fitzpatrick Flanagan Flood Flynn Fogarty Foley Gallagher Geraghty Gleeson Gorman Grady Halpin Hanlon Hayes Healy Heffernan Hennessy Hickey Hogan Horan Hurley Hyland Kavanagh Keane Keating Keegan Keenan Kehoe Kelleher Kelly Kennedy Kenny Kiernan Kinsella Lawlor Leahy Lennon Lynch Lyons Madden Maguire Maher Mahon Malone Mangan Mannion McCabe McCann McCarthy McCormack McDermott McDonagh McGee McGinley McGovern McGrath McGuinness McHugh McKenna McLoughlin McMahon McNally McNamara McNulty Meehan Molloy Moloney Monaghan Mooney Moore Moran Moriarty Morrissey Mulcahy Mullen Mulligan Murphy Murray Murtagh Neville Nolan Nugent O'Brien O'Callaghan O'Connell O'Connor O'Dea O'Donnell O'Donoghue O'Dowd O'Dwyer O'Flynn O'Grady O'Hara O'Keeffe O'Leary O'Mahony O'Malley O'Meara O'Neill O'Regan O'Reilly O'Riordan O'Rourke O'Shea O'Sullivan O'Toole Phelan Power Quigley Quinn Rafferty Redmond Regan Reilly Roche Rooney Ryan Sheehan Sheridan Slattery Smyth Sweeney Tierney Tobin Twomey Walsh Whelan"
);
const JAMAICAN: Pool = P(
  "Alrick Andre Asafa Clive Conroy Courtney Dane Delroy Desmond Devon Donovan Errol Everton Fitzroy Garfield Glenroy Horace Jermaine Junior Kemar Kirk Lennox Leroy Lloyd Marlon Nesta Newton Omar Oral Orlando Oshane Ricardo Rohan Romario Shaun Shemar Tajay Trevor Winston Yohan",
  "Alia Camille Carlene Charmaine Denise Janelle Keisha Kerry-Ann Latoya Marcia Natoya Nadine Shanique Sherone Simone Tanya Tashana Yanique",
  "Allen Bailey Barrett Beckford Blake Bogle Brown Burke Campbell Chambers Clarke Coke Cunningham Dacres Davis Dixon Dunkley Edwards Ellis Forbes Francis Frazer Gayle Gordon Graham Grant Green Harvey Henry Hibbert Hylton Johnson Lawrence Levy Lewis McKenzie McLeod Miller Morgan Morrison Nelson Palmer Parchment Pinnock Powell Reid Richards Ricketts Robinson Rowe Samuels Shirley Simpson Smith Spence Stewart Taylor Thomas Thompson Walters Whyte Williams Wilson Wright"
);

// ---------- Spanish and Portuguese ----------

const MEXICAN: Pool = P(
  "Abraham Adrián Alan Alejandro Alexis Alfredo Andrés Ángel Antonio Armando Arturo Benito Bernardo Brandon Brayan Carlos César Christian Cristóbal Cuauhtémoc Daniel David Diego Edgar Eduardo Efraín Emiliano Emmanuel Enrique Erick Ernesto Esteban Fabián Felipe Fernando Fidel Francisco Gerardo Gilberto Guillermo Gustavo Héctor Heriberto Hugo Ignacio Isaac Isidro Israel Iván Jair Javier Jesús Joaquín Joel Jorge José Juan Julio Kevin Leonardo Lorenzo Luis Manuel Marco Mario Martín Mauricio Miguel Moisés Noé Octavio Omar Óscar Pablo Pedro Rafael Ramiro Ramón Raúl René Ricardo Roberto Rodolfo Rodrigo Rogelio Rubén Salvador Santiago Saúl Sergio Tomás Ulises Uriel Vicente Víctor Yahir",
  "Abigail Adriana Alejandra Alexa Alicia Alma Ana Andrea Araceli Belén Blanca Brenda Carla Carmen Carolina Claudia Cristina Daniela Diana Dulce Elena Elizabeth Erika Esmeralda Fabiola Fátima Fernanda Gabriela Guadalupe Ileana Irene Isabel Itzel Jazmín Jimena Karla Laura Leticia Liliana Lorena Lucía Lupita Mariana María Marisol Mayra Melissa Miriam Mónica Nancy Norma Paola Patricia Perla Raquel Regina Renata Rocío Rosa Sandra Sofía Susana Teresa Valeria Vanessa Verónica Ximena Yazmín Yolanda",
  "Acosta Aguilar Aguirre Alvarado Álvarez Arellano Arias Avalos Ávila Ayala Báez Ballesteros Barajas Barrera Becerra Beltrán Bravo Bustamante Caballero Cabrera Camacho Campos Cano Cárdenas Carrillo Casillas Castañeda Castillo Castro Cervantes Chávez Cisneros Contreras Coronado Corona Cortés Cruz Cuevas De_la_Cruz De_la_Rosa Delgado Díaz Domínguez Durán Elizondo Escobar Espinoza Esquivel Estrada Figueroa Flores Franco Fuentes Galindo Gallegos Galván García Garza Gómez González Guerra Guerrero Gutiérrez Guzmán Hernández Herrera Hinojosa Huerta Ibarra Jáuregui Jiménez Juárez Lara Leal León López Lozano Lucero Luna Macías Maldonado Marín Márquez Martínez Mejía Meléndez Méndez Mendoza Meza Mireles Molina Montes Montoya Mora Morales Moreno Muñoz Murillo Nájera Navarro Nava Ochoa Orozco Ortega Ortiz Osorio Pacheco Padilla Palacios Peña Peralta Pérez Pineda Ponce Quintero Quiroz Ramírez Ramos Rangel Renteria Reyes Reynoso Ríos Rivas Rivera Robles Rocha Rodríguez Rojas Romero Rosales Rosas Rubio Ruiz Salas Salazar Salcedo Salinas Sánchez Sandoval Santana Santiago Santos Saucedo Sepúlveda Serrano Sierra Silva Solano Solís Soria Soto Suárez Tapia Téllez Torres Trejo Treviño Valadez Valdez Valencia Valenzuela Vargas Vázquez Vega Velarde Velázquez Vera Villa Villanueva Villarreal Villegas Zamora Zamudio Zapata Zárate Zavala Zepeda Zúñiga"
);
const CARIBBEAN: Pool = P(
  "Abel Alberto Alexis Amaury Ángel Ariel Ariosvel Arlen Bárbaro Camilo Carlos Dairon Danilo Danny Dariel Edel Eliezer Elvis Emilio Enmanuel Erislandy Ernesto Félix Franklin Geovanny Gerald Héctor Ismael Israel Jeison Jesús Joel Jorge José Josué Juan Junior Leandro Lázaro Leonel Luis Manuel Marcos Miguel Moisés Nelson Oniel Orlando Osmany Osvaldo Pedro Rafael Ramón Raúl Reinier Ricardo Roberto Rolando Roniel Samuel Starling Víctor Wander Wilfredo Yadier Yandel Yasiel Yordan Yunior",
  "Alexandra Ana Arelis Carmen Clarissa Daymara Dayana Elianis Glorimar Idalys Ismary Johanna Katherine Leidy Lisandra Marleidy Mayelin Mirelys Nataly Odalys Paola Rosangel Yaimara Yamilet Yanelis Yarisel Yelena Yessenia Yudit Yuliana",
  "Abreu Acevedo Adames Alfonso Almonte Álvarez Báez Batista Beltré Betancourt Bermúdez Brito Burgos Cabrera Calderón Camejo Cáceres Castellanos Cedeño Collado Colón Cordero Correa Cotto Crespo Cruz Cuesta De_Jesús De_León Del_Valle Delgado Díaz Duarte Durán Encarnación Espinal Estévez Familia Feliciano Fernández Ferrer Figueroa Franco Fuentes García Gómez González Guillén Guzmán Hernández Hidalgo Jiménez Laureano Leyva Lora López Lugo Maldonado Marte Martínez Matos Mejía Méndez Mercado Mercedes Milián Montero Morales Morejón Moreno Nieves Núñez Ortiz Pagán Paulino Peña Peralta Pérez Pimentel Piñero Polanco Quiñones Ramírez Ramos Reinoso Reyes Rivera Robles Rodríguez Rosado Rosario Ruiz Sánchez Santana Santiago Santos Segura Serrano Sosa Soto Suárez Suero Tejada Torres Ureña Valdés Valentín Vargas Vázquez Vega Veloz Ventura Vicente Zayas"
);
const COLOMBIAN: Pool = P(
  "Alejandro Alexander Álvaro Andrés Ángel Anderson Brayan Camilo Carlos César Cristian Daniel Darwin David Deivid Diego Edison Edwin Elkin Emerson Esneider Esteban Estiven Fabián Felipe Fernando Fredy Gabriel Geovanny Germán Harold Héctor Hernán Humberto Iván Jaime Jairo Javier Jefferson Jhon Jhonatan Jonathan Jorge José Juan Julián Kevin Leandro Leonardo Luis Marlon Mateo Mauricio Miguel Nelson Nicolás Óscar Orlando Pablo Pedro Ricardo Rodrigo Rubén Santiago Sebastián Sergio Víctor William Wilmer Yeferson Yerson",
  "Alejandra Ana Andrea Angélica Camila Carolina Catalina Daniela Diana Gabriela Ingrid Isabel Jennifer Jessica Juliana Karen Laura Leidy Lina Luisa Luz Manuela Marcela María Mariana Natalia Paola Paula Sandra Tatiana Valentina Vanessa Verónica Viviana Yesenia",
  "Acosta Aguirre Alzate Álvarez Arango Arboleda Arévalo Arias Ávila Bedoya Bernal Betancur Bolaños Buitrago Burbano Caicedo Calderón Cano Cárdenas Cardona Castaño Castillo Castro Ceballos Correa Cortés Cuesta Díaz Duarte Duque Escobar Fajardo Franco Gallego García Gaviria Giraldo Gómez González Granados Guerrero Gutiérrez Henao Hernández Herrera Hinestroza Hurtado Jaramillo Jiménez León Londoño López Lozano Marín Martínez Medina Mejía Mena Mendoza Molina Montaño Montoya Mora Morales Moreno Moscoso Mosquera Muñoz Murillo Narváez Ocampo Ochoa Orozco Ortiz Ospina Palacios Palomino Pardo Parra Patiño Perea Pérez Pineda Posada Quintero Ramírez Ramos Rentería Restrepo Reyes Ríos Rivas Rodríguez Rojas Romero Rosero Ruiz Salazar Sánchez Serna Sierra Suárez Toro Torres Trujillo Uribe Valderrama Valencia Vallejo Vargas Vásquez Vega Velasco Vélez Villegas Zapata Zuluaga"
);
const PERUVIAN: Pool = P(
  "Aldair Alejandro Alonso Álvaro Ángel Brayan Bruno Carlos César Christian Cristian Daniel David Diego Edgar Eduardo Edwin Elías Erick Fernando Franco Franklin Freddy Gerardo Gian Gonzalo Héctor Henry Hugo Humberto Iván Jaime Jesús Jhon Jhonny Joel Jorge José Juan Julio Kevin Leonardo Luis Marco Mario Marlon Martín Miguel Miller Óscar Paolo Pedro Percy Piero Rafael Raúl Renato Renzo Ricardo Roberto Rodrigo Rolando Ronald Rubén Segundo Sergio Víctor Walter Wilder Yordy",
  "Alejandra Ana Andrea Antonella Brenda Carla Carmen Cecilia Claudia Cristina Daniela Diana Flor Gabriela Jessica Karen Karla Luz Maricielo María Milagros Mónica Nancy Nicole Noelia Patricia Paola Rocío Rosa Rosario Ruth Sandra Sheyla Silvia Sofía Stefany Valeria Vanessa Verónica Yanina",
  "Aguilar Alarcón Alva Apaza Aquino Arce Arias Ayala Baldeón Bautista Benavides Cáceres Calderón Canales Cárdenas Carrasco Castillo Castro Ccori Chávez Choque Chuquimia Condori Contreras Córdova Cruz Cueva Cusi Delgado Díaz Espinoza Fernández Flores Galarza Gamarra García Gómez Gonzales Guevara Gutiérrez Guzmán Herrera Hinostroza Huamán Huanca Huaranga Huerta Illanes Jara Lazo León Limachi Loayza López Mamani Martínez Medina Mendoza Meza Montes Morales Navarro Núñez Ochoa Olivera Oré Ortega Ortiz Pacheco Palacios Palomino Paredes Paz Peña Peralta Pérez Pinto Ponce Portugal Poma Quino Quintana Quiroz Quispe Ramírez Ramos Reyes Ríos Rivera Rodríguez Rojas Romero Ruiz Saavedra Salas Salazar Sánchez Silva Solís Sosa Soto Tapia Tello Ticona Torres Valdivia Valverde Vargas Vásquez Vega Velásquez Vera Vilca Villanueva Yupanqui Zárate Zavaleta Zegarra"
);
const ECUADORIAN: Pool = P(
  "Alexander Andrés Ángel Bryan Byron Carlos Christian Cristhian Danny Darío Darwin David Diego Edison Édgar Fabricio Fausto Félix Fernando Fidel Franklin Freddy Galo Gabriel Geovanny Germán Héctor Holger Ítalo Jairo Javier Jefferson Jhon Jimmy John Jonathan Jorge José Juan Kevin Leonardo Luis Marco Marlon Michael Miguel Milton Nelson Óscar Pablo Patricio Paúl Pedro Ramiro Ricardo Roberto Rolando Romario Santiago Segundo Víctor Walter Washington Wilson Xavier",
  "Adriana Alexandra Ana Andrea Carla Carmen Cristina Daniela Diana Gabriela Génesis Gissela Janeth Jéssica Johanna Karen Karla Katherine Lorena María Mariuxi Maritza Mayra Mercedes Mónica Narcisa Paola Rosa Sandra Silvana Tamara Tatiana Valeria Verónica Viviana",
  "Alcívar Andrade Angulo Arroyo Ayoví Bailón Benítez Bone Bravo Briones Cabezas Caicedo Cáceres Castillo Cedeño Cevallos Chalá Chávez Chila Corozo Cortez Delgado Espinoza Estupiñán Falcones Flores García Guagua Guamán Guerrero Hurtado Intriago Lara Loor López Macías Medranda Méndez Mendoza Mera Mero Minda Moreira Morocho Mosquera Muñoz Narváez Navarrete Nazareno Ordóñez Ortiz Palma Paredes Parrales Pazmiño Perlaza Pico Pilay Pincay Ponce Preciado Quinde Quiñónez Quishpe Ramírez Reasco Reyes Rivas Rodríguez Salazar Salvatierra Sánchez Santana Solórzano Tenorio Toapanta Toala Vaca Valencia Vélez Vera Villacís Villavicencio Yánez Zambrano Zamora"
);
const CHILEAN: Pool = P(
  "Alan Alejandro Álvaro Andrés Benjamín Bastián Boris Camilo Carlos Cristián Cristóbal Claudio Daniel Danilo David Diego Eduardo Erick Esteban Fabián Felipe Fernando Francisco Franco Gabriel Gonzalo Guillermo Héctor Hernán Ignacio Iván Jaime Javier Jean Joaquín Jorge José Juan Kevin Leonardo Luis Marcelo Marco Martín Matías Mauricio Maximiliano Miguel Nelson Nicolás Óscar Pablo Patricio Pedro Ricardo Rodrigo Sebastián Sergio Tomás Vicente Víctor Yerko",
  "Alejandra Ana Andrea Antonia Bárbara Camila Carla Carolina Catalina Claudia Constanza Cristina Daniela Fernanda Francisca Gabriela Isidora Javiera Josefa Karen Karina Lorena Macarena Marcela María Natalia Nicole Pamela Paola Paulina Pía Romina Sofía Tamara Valentina Valeria Verónica Yasna",
  "Abarca Acevedo Acuña Aguilera Alarcón Aliaga Araneda Aravena Araya Arriagada Astudillo Ávila Barraza Barría Barrientos Bravo Bustamante Bustos Caro Carrasco Cárdenas Castillo Catalán Cerda Cid Contreras Cortés Donoso Escobar Espinoza Farías Fernández Figueroa Flores Fuentealba Fuentes Gallardo Garrido Godoy González Guajardo Gutiérrez Henríquez Hernández Herrera Hidalgo Inostroza Jara Jeldres Jorquera Lagos Leiva Llanos López Mancilla Marín Martínez Medel Medina Méndez Molina Mora Morales Moraga Moya Muñoz Navarrete Neira Norambuena Núñez Olivares Orellana Ormeño Oyarzún Palma Parra Paredes Pérez Pino Pizarro Ponce Quezada Ramírez Reyes Riffo Riquelme Rivera Rojas Saavedra Salazar Salinas San_Martín Sánchez Sandoval Santander Sepúlveda Silva Soto Tapia Toro Torres Ulloa Urrutia Valdebenito Valdés Valenzuela Vargas Vásquez Vega Venegas Vera Vergara Vidal Villalobos Yáñez Zamorano Zúñiga"
);
const RIOPLATENSE: Pool = P(
  "Agustín Alan Alejo Axel Bautista Braian Bruno Cristian Damián Daniel Darío Diego Emanuel Emiliano Enzo Esteban Exequiel Ezequiel Fabricio Facundo Federico Fernando Franco Gabriel Gastón Germán Gonzalo Guido Gustavo Hernán Ignacio Iván Joaquín Jonathan Jorge Juan Julián Kevin Lautaro Leandro Leonardo Lisandro Luca Luciano Marcelo Marcos Mariano Martín Matías Mauro Maximiliano Miguel Nahuel Nicolás Pablo Ramiro Rodrigo Santiago Sebastián Sergio Thiago Tobías Tomás Valentín Walter",
  "Agustina Ailén Andrea Antonella Aylén Belén Brenda Camila Candela Carla Carolina Celeste Constanza Daiana Daniela Florencia Gisela Jimena Julieta Lucía Luciana Macarena Magalí Malena Marcela Martina Melina Micaela Milagros Natalia Noelia Paula Rocío Romina Sabrina Sofía Solange Valentina Vanesa Victoria Yamila",
  "Acosta Acuña Aguirre Albornoz Alderete Alonso Altamirano Álvarez Arce Arias Ávalos Ávila Bazán Benítez Bianchi Blanco Bravo Britos Bustos Cabrera Cáceres Campos Cardozo Carrizo Castillo Castro Colombo Córdoba Coronel Correa Domínguez Duarte Escobar Escudero Espíndola Fernández Ferrari Ferreyra Figueroa Flores Franco Fuentes Gallardo Galván García Gauna Giménez Godoy Gómez González Guzmán Hernández Herrera Ibáñez Juárez Ledesma Leguizamón Leiva López Lucero Luna Luque Maidana Maldonado Mansilla Mareco Martínez Medina Méndez Mendoza Meza Miranda Molina Montenegro Morales Moreno Moyano Muñoz Navarro Nievas Núñez Ojeda Olivera Ortega Ortiz Páez Palacios Paz Peralta Pereyra Pérez Ponce Quiroga Ramírez Ramos Ríos Rivero Robledo Rodríguez Rojas Roldán Romano Romero Rossi Ruiz Russo Sánchez Silva Silvera Soria Sosa Soto Suárez Tévez Toledo Torres Valdez Varela Vargas Vázquez Vega Vera Verón Villalba Yapura Zárate"
);
const SPANISH: Pool = P(
  "Aarón Adrián Agustín Aitor Alberto Alejandro Alfonso Álvaro Andrés Ángel Antonio Arturo Asier Borja Carlos César Cristian Daniel David Diego Eduardo Enrique Ernesto Esteban Fernando Francisco Gabriel Gerard Gonzalo Guillermo Héctor Hugo Ibai Ignacio Iker Ismael Iván Izan Jaime Javier Jesús Joan Joaquín Joel Jon Jordi Jorge José Juan Julen Julián Kepa Lucas Luis Manuel Marc Marcos Mario Martín Mateo Miguel Mikel Nacho Nicolás Óscar Pablo Pau Pedro Rafael Ramón Raúl Ricardo Roberto Rodrigo Rubén Salvador Samuel Santiago Sergi Sergio Tomás Unai Víctor Xabier Xavi Yeray",
  "Adriana Aina Ainhoa Alba Alejandra Alicia Ana Andrea Ángela Beatriz Belén Blanca Carla Carlota Carmen Carolina Celia Clara Claudia Cristina Elena Emma Esther Eva Inés Irene Isabel Itziar Julia Laia Laura Leire Lucía Lola Lorena Macarena Mar María Marina Marta Miriam Mónica Naiara Natalia Nerea Noelia Nuria Olga Paula Pilar Raquel Rocío Rosa Sandra Sara Silvia Sofía Sonia Teresa Triana Vega Verónica Yolanda",
  "Aguilar Aguirre Alonso Álvarez Arias Arroyo Aznar Ballesteros Barrios Benítez Bernal Bilbao Blanco Bravo Caballero Cabello Cabrera Calvo Campos Cano Carballo Carmona Carrasco Castaño Castillo Castro Cerdán Crespo Cruz Cuesta Delgado Díaz Díez Domínguez Durán Esteban Etxeberria Fernández Ferrer Flores Fuentes Gallardo Gallego García Garrido Gil Giménez Gómez González Guerrero Gutiérrez Heredia Hernández Herrera Herrero Hidalgo Ibáñez Iglesias Izquierdo Jiménez Lara León López Lorenzo Lozano Marín Márquez Martín Martínez Méndez Medina Merino Molina Montero Montes Mora Morales Moreno Muñoz Navarro Nieto Núñez Ortega Ortiz Pardo Parra Pascual Pastor Peña Pérez Prieto Puig Ramírez Ramos Redondo Rey Reyes Rivas Rodríguez Román Romero Rubio Ruiz Sáez Sánchez Santana Santiago Santos Sanz Serrano Soler Soto Suárez Torres Vargas Vázquez Vega Velasco Vera Vicente Vidal Zabala"
);
const BRAZIL: Pool = P(
  "Adriano Alan Alex Alexandre Allan Anderson André Antônio Arthur Augusto Breno Bruno Caio Carlos Cássio César Cláudio Cleiton Cristiano Daniel Danilo Davi Denilson Dênis Diego Diogo Douglas Eduardo Elias Emerson Éric Fábio Felipe Fernando Flávio Francisco Gabriel Geraldo Gilberto Gilson Guilherme Gustavo Henrique Hugo Igor Ítalo Iuri Ivan Jackson Jean Jefferson João Jonas Jorge José Josué Júlio Júnior Kauê Kléber Leandro Léo Leonardo Lucas Luciano Luiz Marcelo Márcio Marcos Mateus Matheus Maurício Mauro Michel Miguel Murilo Natan Nélson Otávio Pablo Paulo Pedro Rafael Ramon Raul Renan Renato Ricardo Roberto Robson Rodolfo Rodrigo Rogério Romário Ronaldo Rubens Samuel Sérgio Sidney Thales Thiago Tiago Uelinton Vagner Valdir Victor Vinicius Vitor Wagner Wallace Washington Wellington Wesley William Yago Yuri",
  "Adriana Aline Amanda Ana Andressa Ângela Bárbara Beatriz Bianca Bruna Camila Carla Carolina Cláudia Cristiane Daiane Daniela Débora Denise Eduarda Elaine Eliane Érica Fabiana Fernanda Flávia Franciele Gabriela Giovana Gisele Graziele Isabela Ingrid Jaqueline Jéssica Joana Joyce Júlia Juliana Karen Karine Karla Kelly Larissa Laura Letícia Lívia Lorena Luana Lúcia Luiza Maiara Marcela Maria Mariana Marília Marina Mayra Michele Milena Mônica Natália Nathália Patrícia Paula Poliana Priscila Rafaela Raquel Rayssa Rebeca Renata Rita Roberta Sabrina Samara Sandra Sara Silvana Simone Sofia Stephanie Taís Talita Tatiana Thaís Vanessa Vera Vitória Viviane Yasmin",
  "Abreu Aguiar Alencar Almeida Alves Amaral Amorim Andrade Antunes Aragão Araújo Arruda Assis Ávila Azevedo Barbosa Barreto Barros Bastos Batista Bezerra Bittencourt Borges Braga Brandão Brito Bueno Caldas Camargo Campos Cardoso Carneiro Carvalho Castro Cavalcante Cavalcanti Chaves Coelho Corrêa Costa Coutinho Couto Cruz Cunha Damasceno Dantas Dias Domingues Duarte Esteves Farias Fernandes Ferraz Ferreira Figueiredo Fonseca França Franco Freire Freitas Furtado Galvão Garcia Gomes Gonçalves Guimarães Leal Leão Leite Lemos Lima Lins Lira Lopes Luz Macedo Machado Magalhães Maia Marques Martins Matos Medeiros Meireles Mello Melo Mendes Mendonça Menezes Mesquita Miranda Monteiro Moraes Moreira Moura Muniz Nascimento Neves Nogueira Nunes Oliveira Pacheco Padilha Paiva Paixão Passos Paz Peixoto Pereira Peres Pimentel Pinheiro Pinto Pires Porto Prado Queiroz Quintana Ramos Rangel Rego Reis Rezende Ribeiro Rios Rocha Rodrigues Sales Salgado Sampaio Santana Santos Saraiva Siqueira Silva Silveira Simões Soares Souza Tavares Teixeira Teles Toledo Torres Trindade Vargas Vasconcelos Vaz Viana Vidal Vieira Vilela Xavier"
);
const PORTUGUESE: Pool = P(
  "Afonso Alexandre André António Artur Bernardo Bruno Carlos Cláudio Cristiano Daniel David Diogo Duarte Edgar Eduardo Emanuel Fábio Fernando Filipe Francisco Frederico Gabriel Gil Gonçalo Guilherme Hélder Henrique Hugo Igor Ivo João Joaquim Jorge José Leandro Leonardo Lourenço Luís Manuel Marco Mário Martim Miguel Nélson Nuno Paulo Pedro Rafael Ricardo Roberto Rodrigo Rúben Rui Salvador Samuel Santiago Sérgio Simão Telmo Tiago Tomás Valter Vasco Vítor",
  "Ana Andreia Bárbara Beatriz Carla Carolina Catarina Cátia Clara Cláudia Daniela Diana Filipa Francisca Inês Joana Leonor Liliana Mafalda Margarida Maria Mariana Marta Matilde Mónica Patrícia Rafaela Raquel Rita Sandra Sara Sofia Sónia Susana Tânia Teresa Vanessa Vera",
  "Abrantes Abreu Almeida Alves Amaral Amorim Andrade Anjos Antunes Araújo Azevedo Baptista Barbosa Barros Bento Borges Branco Brito Caetano Campos Cardoso Carneiro Carvalho Castro Coelho Correia Costa Coutinho Cruz Cunha Dias Domingues Duarte Esteves Faria Fernandes Ferreira Figueiredo Fonseca Freitas Gaspar Gomes Gonçalves Gouveia Guerra Guerreiro Henriques Jesus Lopes Lourenço Loureiro Lima Macedo Machado Magalhães Maia Marques Martins Matias Matos Melo Mendes Miranda Monteiro Morais Moreira Mota Moura Nascimento Neves Nogueira Nunes Oliveira Pacheco Paiva Pereira Pinheiro Pinho Pinto Pires Ramalho Ramos Reis Ribeiro Rocha Rodrigues Santos Saraiva Seixas Silva Simões Soares Sousa Tavares Teixeira Torres Valente Vaz Vicente Vieira Vilaça Xavier"
);
const ANGOLAN: Pool = P(
  "Adilson Alberto Amílcar Anselmo Aurélio Baltazar Benvindo Cláudio Demarte Domingos Edson Elias Fernando Gelson Geraldo Hélder Honório Isaac Ivan João José Júlio Kiala Leonel Manucho Manuel Mário Mateus Miguel Moisés Nelson Nzuzi Osvaldo Paulo Pedro Rui Sebastião Simão Valdemar Yuri Zeca",
  "Albertina Ana Benvinda Celestina Conceição Domingas Esperança Fátima Isabel Ivone Joaquina Luísa Luzia Madalena Marcelina Maria Marta Natália Rosa Teresa",
  "Agostinho Alfredo André Antónia António Baptista Bartolomeu Bento Bernardo Cabaça Calunga Capemba Cardoso Cassule Chitumba Correia Cristóvão Cunha Dala Domingos Dombele Ernesto Fernandes Fortunato Francisco Gaspar Gonga Jamba João Joaquim José Kiala Kiluanji Kimbundu Lourenço Lukoki Manuel Massunguna Mateus Mbala Mendes Miguel Muanza Neto Ngola Nsingui Paulo Pedro Quissanga Samba Santos Sebastião Simão Tavares Teixeira Tomás Zage Zua"
);

// ---------- Western Europe ----------

const FRENCH: Pool = P(
  "Adrien Alban Alexandre Alexis Anthony Antoine Arnaud Arthur Aurélien Axel Baptiste Bastien Benjamin Benoît Boris Bryan Cédric Christophe Clément Corentin Cyril Damien David Dimitri Dorian Dylan Édouard Émile Enzo Erwan Étienne Fabien Fabrice Florent Florian Franck Frédéric Gabriel Gaël Gaëtan Geoffrey Grégory Guillaume Hugo Jérémy Jérôme Jordan Jules Julien Kevin Kilian Laurent Léo Loïc Louis Lucas Ludovic Marvin Mathieu Mathis Maxence Maxime Mickaël Morgan Nathan Nicolas Noé Olivier Paul Philippe Pierre Quentin Raphaël Rémi Robin Romain Rudy Samuel Sébastien Simon Steven Stéphane Sylvain Teddy Théo Thibault Thomas Tom Tristan Valentin Victor Vincent William Xavier Yann Yoann",
  "Adèle Agathe Alexia Alice Alizée Amandine Amélie Anaëlle Anaïs Audrey Aurélie Axelle Camille Candice Capucine Carla Caroline Cécile Célia Charlène Charlotte Chloé Claire Clara Coralie Cyrielle Élise Élodie Émilie Emma Estelle Eva Flavie Gaëlle Héloïse Inès Jade Jeanne Julie Juliette Justine Laura Léa Léna Lisa Lola Louise Lucie Lucile Maëlys Manon Margaux Marie Marine Marion Mathilde Maud Mélanie Mélissa Morgane Noémie Océane Pauline Romane Sabrina Salomé Sandra Sarah Solène Valentine Vanessa Zoé",
  "Adam André Arnaud Aubert Bailly Barbier Barre Benoit Berger Bernard Bertin Bertrand Besson Blanc Blanchard Bonnet Boucher Bourgeois Bouvier Brun Brunet Carlier Caron Carpentier Charpentier Chevalier Clément Colin Collet Cordier Cousin David Delattre Delaunay Delorme Denis Deschamps Dubois Dufour Dumas Dumont Dupont Dupuis Dupuy Durand Duval Fabre Faure Ferrand Fleury Fontaine Fournier François Gaillard Garnier Gauthier Gérard Germain Gilbert Girard Giraud Grondin Guérin Guillot Hamon Henry Hervé Hubert Huet Humbert Jacob Jacquet Joly Julien Lacroix Lambert Langlois Laporte Launay Laurent Lebrun Leclerc Lecomte Lefebvre Lefèvre Legendre Léger Legrand Lemaire Lemaître Lemoine Leroux Leroy Lévêque Lucas Mallet Marchal Marchand Martin Marty Masson Mathieu Maury Ménard Mercier Meunier Meyer Michaud Michel Millet Monnier Moreau Morel Morin Moulin Muller Nicolas Noël Olivier Pasquier Pelletier Perez Perrier Perrin Perrot Petit Picard Pichon Pierre Poirier Pons Poulain Prévost Rémy Renard Renaud Renault Rey Reynaud Richard Rivière Robert Robin Roche Roger Rolland Rousseau Roussel Roux Roy Royer Schmitt Simon Tessier Thibault Thomas Vasseur Vidal Vincent Voisin"
);
const QUEBEC: Pool = P(
  "Alexandre Antoine Benoît Charles David Dominic Éric Étienne Félix François Frédéric Gabriel Guillaume Hugo Jean-François Jérémie Jonathan Julien Justin Louis-Philippe Marc-André Mathieu Maxime Michaël Nicolas Olivier Patrick Philippe Pierre-Luc Raphaël Samuel Sébastien Simon Steve Vincent William Xavier Yan Yannick",
  "Amélie Andréanne Ariane Audrey Catherine Élise Émilie Gabrielle Geneviève Isabelle Jade Jessica Josiane Julie Karine Laurence Marie-Ève Marie-Pier Maude Mélissa Mylène Noémie Sabrina Sarah Stéphanie Valérie Véronique",
  "Beaudoin Beaulieu Bédard Bélanger Bergeron Bernier Bertrand Blais Boisvert Boivin Bolduc Bouchard Boucher Boudreau Brisebois Caron Charbonneau Champagne Cloutier Côté Couture Cyr Demers Desjardins Deschênes Dubé Dufour Fortin Fournier Gagné Gagnon Gaudreault Gauthier Gingras Giroux Goulet Grenier Hébert Houle Jobin Labelle Labrecque Lachance Lacombe Lambert Landry Langlois Lapierre Lapointe Lavoie Leblanc Leclerc Lefebvre Lemay Lemieux Lessard Lévesque Martel Ménard Michaud Morin Morissette Nadeau Ouellet Paquette Paradis Parent Pelletier Perron Plante Poirier Poulin Proulx Rioux Roy Savard Simard Tanguay Tessier Therrien Thibault Tremblay Trudel Turcotte Vachon Villeneuve"
);
const FRENCH_AFRICAN: Pool = P(
  "Abdoulaye Alassane Boubacar Bryan Cédric Christian Christopher Dany Emmanuel Franck Freddy Grégory Ibrahima Jean-Marc Jordan Kevin Lamine Loïc Mamadou Mickaël Moussa Ousmane Patrick Prince Samba Steeve Steven Teddy Wilfried Yannick Yoann",
  "Aïssata Aminata Assa Christelle Coumba Diariatou Fatou Grâce Jessica Laetitia Maïmouna Mariam Merveille Naomie Ornella Sandrine",
  "Bakayoko Bah Camara Cissé Coulibaly Dembélé Diabaté Diakité Diallo Diarra Diop Doucouré Dramé Fofana Kalombo Kanté Keïta Konaté Koné Koulibaly Lubamba Mabiala Makiese Mavinga Mendy Mukoko Mulumba N'Diaye N'Guessan Ngoma Nsimba Ouattara Sacko Sané Sangaré Sidibé Sissoko Sow Sylla Tavares Touré Traoré Zola"
);
const GERMAN: Pool = P(
  "Adrian Alexander Andreas Bastian Ben Benedikt Benjamin Björn Carsten Christian Christoph Constantin Daniel David Dennis Dominik Elias Emil Erik Fabian Felix Finn Florian Frank Hannes Hendrik Henrik Jan Jannik Jens Joachim Johannes Jonas Jonathan Julian Kai Kevin Konstantin Lars Lennart Leon Lorenz Luca Lukas Manuel Marcel Marco Marius Mark Markus Marvin Matthias Max Maximilian Michael Moritz Nico Niklas Nils Noah Ole Oliver Oskar Pascal Patrick Paul Peter Philipp Rene Robert Robin Roman Sascha Sebastian Simon Stefan Steffen Sven Thomas Thorsten Till Tim Timo Tobias Tom Uwe Vincent Yannick",
  "Alina Andrea Angelina Anja Anna Annika Antonia Carina Carolin Charlotte Christina Clara Denise Elena Elisa Emilia Emma Eva Franziska Hannah Helena Jana Janina Jasmin Jennifer Jessica Johanna Judith Julia Karina Katharina Katja Kim Kristina Lara Laura Lea Lena Leonie Lina Lisa Luisa Maria Marie Marlene Melanie Melina Merle Mia Michelle Miriam Nadine Nele Nicole Nina Pauline Pia Ronja Sabrina Sandra Sara Sarah Selina Sina Sofie Sophia Sophie Stefanie Tanja Theresa Vanessa Verena Victoria",
  "Adler Albrecht Arnold Bach Baier Bauer Baumann Beck Becker Beckmann Berger Bergmann Böhm Brandt Braun Breuer Busch Conrad Dietrich Dietz Ebert Eckert Engel Ernst Fiedler Fischer Franke Frank Friedrich Fritz Fuchs Geiger Gerlach Graf Groß Günther Haas Hahn Hartmann Heinrich Heinz Heller Hermann Herrmann Hoffmann Hofmann Horn Huber Jäger Jahn Jansen Jung Kaiser Keller Kirsch Klein Koch Köhler König Kraft Kramer Kraus Krause Krebs Krüger Kuhn Kühn Lang Lange Lehmann Lenz Lindner Lorenz Ludwig Lutz Maier Martin Marx Maurer Mayer Meier Meyer Möller Moser Müller Neubauer Neumann Nowak Otto Paul Peters Pfeiffer Pohl Richter Ritter Roth Sander Sauer Schäfer Scherer Schilling Schindler Schmid Schmidt Schmitt Schmitz Schneider Schreiber Schröder Schubert Schulte Schulz Schulze Schumacher Schuster Schwarz Seidel Simon Sommer Stein Steiner Thiel Thomas Ulrich Vogel Vogt Voigt Voss Wagner Walter Weber Weiß Wendt Werner Winkler Winter Witt Wolf Ziegler Zimmermann"
);
const SWISS: Pool = P(
  "Adrian Alain Andreas Andri Beat Christian Christoph Cyrill Daniel David Dario Dominik Fabian Fabio Flavio Gian Jan Joel Jonas Kilian Kevin Lars Lukas Marc Marcel Marco Mario Martin Matthias Michael Nico Pascal Patrick Philipp Ramon Raphael Remo Reto Roger Roland Roman Samuel Sandro Severin Silvan Simon Stefan Sven Thomas Tobias Urs Yannick Yves",
  "Alessia Alexandra Andrea Anja Carina Céline Chiara Claudia Corinne Daniela Fabienne Flavia Jana Jasmin Julia Larissa Laura Lea Lena Livia Luana Manuela Martina Melanie Michelle Nadine Nicole Nina Ramona Rahel Sabrina Sandra Sara Selina Seraina Simone Sina Sophie Tanja Vanessa",
  "Aebi Aeschlimann Ammann Amstutz Arnold Bachmann Baumann Baumgartner Bieri Bissig Bolliger Bosshard Brunner Bucher Bühler Bürgi Burri Eberle Egger Eigenmann Fankhauser Fässler Fischer Flückiger Frei Frey Friedli Furrer Gasser Gerber Gisler Graf Gut Haas Hasler Hauser Hess Hofer Hofstetter Huber Hug Imhof Isler Jäggi Kaufmann Keller Kohler Koller Küng Kunz Lehmann Leuenberger Liechti Lüthi Lutz Marti Maurer Meier Meyer Moser Müller Niederberger Odermatt Oberholzer Pfister Ramseier Ritter Rohner Roth Rüegg Ryser Schär Schaub Scherrer Schmid Schneider Schnyder Schwarz Schweizer Seiler Senn Sommer Stadelmann Stalder Steffen Steiner Steinmann Stettler Stocker Stucki Studer Suter Tanner Tobler Trachsel Von_Allmen Von_Arx Wäfler Walker Weber Wenger Wicki Widmer Winkler Wyss Zaugg Zbinden Zehnder Ziegler Zimmermann Zürcher"
);
const AUSTRIAN: Pool = P(
  "Alexander Andreas Benedikt Benjamin Bernd Bernhard Christian Christoph Clemens Daniel David Dominik Fabian Felix Florian Gabriel Georg Gerald Gernot Gregor Günther Hannes Harald Jakob Johannes Jonas Julian Karl Kilian Klaus Lorenz Lukas Manuel Marcel Mario Markus Martin Matthias Maximilian Michael Moritz Niklas Patrick Paul Peter Philipp Raphael Richard Robert Roland Roman Sebastian Simon Stefan Thomas Tobias Valentin Wolfgang",
  "Alexandra Andrea Anja Anna Barbara Bettina Birgit Carina Christina Daniela Doris Elisabeth Eva Iris Isabella Jasmin Johanna Julia Katharina Kerstin Kristina Laura Lena Lisa Magdalena Manuela Maria Marlene Martina Melanie Michaela Miriam Monika Nadine Nicole Nina Sabrina Sandra Sarah Sophie Stefanie Tanja Theresa Valentina Vanessa Verena Victoria",
  "Aichinger Aigner Auer Bauer Berger Binder Bichler Brandstätter Brunner Denk Dorfer Ebner Eder Egger Eibl Eichinger Fellner Fink Fischer Fuchs Gasser Grabner Gruber Haas Haider Haslinger Heindl Hofer Hofbauer Holzer Hölzl Huber Hutter Jäger Kainz Karner Kaufmann Kern Kirchner Klammer Klein Knapp Kofler Koller König Krammer Kreuzer Lackner Lang Lechner Lehner Leitner Lindner Maier Mair Maurer Mayer Mayr Mayrhofer Moser Müller Neubauer Neuhauser Nußbaumer Ortner Pichler Pirker Plank Posch Prinz Pucher Rainer Rauch Reiter Resch Riedl Rieder Riegler Schmid Schneider Schober Schuster Schwaiger Schwarz Seidl Seiler Sommer Stadler Steiner Steinbauer Stöckl Strasser Strobl Thaler Unger Wagner Wallner Weber Weiss Wieser Wimmer Winkler Winter Wolf Zauner Zeller"
);
const DUTCH: Pool = P(
  "Bart Bas Ben Boris Bram Casper Cas Coen Daan Danny Dennis Dirk Erik Frank Gijs Guus Hans Hugo Jan Jasper Jelle Jeroen Jesse Job Joost Joris Kees Kevin Koen Lars Lennart Levi Lucas Luuk Maarten Marco Mark Martijn Mats Max Melvin Michiel Mick Niels Nick Pepijn Pieter Quinten Remco Rick Rico Rob Robin Roel Ruben Sander Sem Sjoerd Stefan Stijn Sven Teun Thijs Thomas Tijmen Tim Tom Tycho Vincent Wesley Willem Wouter",
  "Amber Anna Anne Anouk Britt Charlotte Danique Demi Elise Emma Esmee Eva Femke Fleur Floor Iris Isa Julia Kim Laura Lieke Lisa Lotte Maartje Manon Marloes Merel Mila Naomi Nienke Noa Nina Puck Renske Roos Sanne Sophie Suzanne Tess Vera Yara",
  "Bakker Beekman Bos Bosch Brouwer Bruins De_Boer De_Bruijn De_Graaf De_Groot De_Haan De_Jong De_Koning De_Lange De_Leeuw De_Ruiter De_Vries De_Wit Dekker Dijkstra Driessen Evers Faber Gerritsen Groen Hartman Hendriks Hermans Hoekstra Hofman Hoogland Huisman Jacobs Jansen Janssen Koning Koster Kramer Kuiper Kuipers Maas Martens Meijer Mol Molenaar Mulder Oosterhuis Peters Postma Prins Post Schipper Schouten Smeets Smit Smits Sanders Timmermans Van_Beek Van_Dam Van_den_Berg Van_den_Bosch Van_den_Brink Van_den_Heuvel Van_der_Heijden Van_der_Laan Van_der_Linden Van_der_Meer Van_der_Veen Van_der_Velde Van_der_Wal Van_Dijk Van_Dongen Van_Es Van_Leeuwen Van_Loon Van_Vliet Van_Wijk Veenstra Verbeek Verhoeven Vermeulen Vink Visser Vos Wessels Willems Wolters Zijlstra"
);
const SURINAMESE: Pool = P(
  "Andwele Brian Clyde Danny Delano Dwight Edson Ferdinand Gilbert Gilmar Giovanni Jairzinho Jermaine Jurgen Kenneth Leroy Marlon Melvin Michel Orlando Patrick Quincy Rayen Regilio Rodney Ruben Ryan Sergio Shaquille Stanley Winston",
  "Chantal Denise Diana Jennifer Joyce Kimberly Letitia Natasha Priscilla Rowena Sharon Shirley Vanessa",
  "Alberg Amatdjais Biervliet Blijd Bhagwandas Burleson Cairo Doest Emanuels Esajas Fernand Gemerts Helstone Hooi Jagroep Kartosen Kersten Koorndijk Landveld Lieveld Linger Misiedjan Monsels Pengel Pinas Pocorni Ramdin Reiziger Rijssel Sedney Seedo Sordam Tjon Uiterloo Valies Veldwijk Verwey Vrede Wijngaarde Zeefuik"
);
const FLEMISH: Pool = P(
  "Arne Bart Bram Brecht Dieter Dries Gert Glenn Jan Jelle Jens Jeroen Joris Karel Kenny Kevin Koen Kobe Laurens Lander Lennert Lowie Luca Mathias Matthias Maxim Michiel Niels Nick Pieter Robbe Ruben Sam Seppe Simon Stef Stijn Thibaut Thomas Tibo Tom Tuur Vincent Wannes Ward Wout Yannick Yves",
  "Amber An Britt Charlotte Elien Eline Emma Evi Femke Fien Hanne Heleen Ine Julie Karen Kato Katrien Laura Leen Lien Lies Lise Lotte Marie Nele Nina Sara Silke Sofie Tine Yana",
  "Aerts Baert Bauwens Beckers Bogaert Bogaerts Bosmans Callens Ceulemans Claes Claessens Cools Coppens Cornelis Daems De_Backer De_Bock De_Clercq De_Coninck De_Cock De_Meyer De_Pauw De_Smedt De_Smet De_Vos De_Wilde Declercq Desmet Devos Geerts Goossens Hendrickx Hermans Jacobs Janssens Lambrechts Lemmens Lenaerts Maes Martens Mertens Michiels Moens Nijs Pauwels Peeters Pieters Segers Smets Somers Stevens Thijs Thys Timmermans Van_Acker Van_Damme Van_den_Bossche Van_den_Broeck Van_de_Velde Van_Hecke Van_Hoof Vandenberghe Vandamme Verbeke Verhaeghe Verlinden Vermeersch Vermeiren Verstraete Wauters Willems Wouters Wuyts"
);
const WALLOON: Pool = P(
  "Adrien Alexandre Alexis Antoine Arnaud Arthur Benjamin Benoît Bryan Cédric Christophe Corentin David Denis Dylan Florian François Frédéric Geoffrey Grégory Guillaume Hugo Jérôme Jonathan Jordan Julien Kevin Laurent Loïc Logan Lucas Maxime Mathieu Michaël Nathan Nicolas Olivier Philippe Pierre Quentin Romain Sébastien Simon Steve Thibaut Thomas Valentin Vincent Xavier",
  "Alice Amandine Aurélie Audrey Camille Caroline Catherine Céline Charlotte Delphine Élodie Émilie Florence Jessica Julie Justine Laura Laurence Lucie Manon Marie Marine Mélanie Nathalie Océane Pauline Sarah Sophie Valérie Virginie",
  "Adam André Baudoin Bodart Bertrand Boulanger Charlier Collard Collignon Colson Cornet Dardenne Delhaye Delvaux Denis Deprez Dethier Deville Dubois Dumont Dupont Durand Evrard Fontaine François Georges Gérard Gillet Goffin Grégoire Guillaume Hardy Henry Hubert Jacquemin Jacques Lacroix Lambert Laurent Leclercq Lecomte Legrand Lejeune Lemaire Leroy Libert Louis Marchal Martin Massart Mathieu Michaux Michel Noël Parmentier Petit Philippe Piette Pirard Poncelet Remacle Renard Renson Rousseau Servais Simon Thiry Thomas Toussaint Urbain Warnier Wathelet Wauthier"
);
const SWEDISH: Pool = P(
  "Adam Albin Alexander Anders Andreas Anton Arvid August Axel Benjamin Björn Christian Christoffer Daniel David Elias Emil Erik Felix Filip Fredrik Gabriel Gustav Hampus Henrik Hugo Isak Jakob Jesper Jimmy Joakim Joel Johan John Jonas Jonathan Karl Kristian Lars Leo Linus Ludvig Lukas Magnus Marcus Martin Mattias Max Mikael Måns Niklas Nils Noel Oliver Olle Oscar Patrik Per Pontus Rasmus Rikard Robin Samuel Sebastian Simon Stefan Tim Tobias Tommy Viggo Viktor William",
  "Agnes Alice Alva Amanda Anna Astrid Cecilia Cornelia Ebba Elin Ellen Elsa Emelie Emma Erika Felicia Filippa Frida Hanna Hilda Ida Ingrid Isabella Jenny Johanna Josefin Julia Karin Klara Kristina Linnea Lisa Lova Lovisa Maja Malin Maria Matilda Moa Nathalie Nora Olivia Saga Sandra Sanna Sara Selma Sofia Stina Therese Tilde Tuva Vera Wilma",
  "Abrahamsson Åberg Åkesson Andersson Andreasson Arvidsson Axelsson Bengtsson Berg Berggren Berglund Bergman Bergqvist Bergström Björk Björklund Blom Blomqvist Claesson Dahl Dahlberg Danielsson Ek Eklund Ekström Eliasson Engström Eriksson Falk Forsberg Fransson Fredriksson Gunnarsson Gustafsson Håkansson Hansson Hedlund Hellström Henriksson Hermansson Holm Holmberg Holmgren Isaksson Jakobsson Jansson Johansson Jonasson Jonsson Jönsson Karlsson Larsson Lind Lindberg Lindgren Lindholm Lindqvist Lindström Löfgren Lund Lundberg Lundgren Lundin Lundqvist Lundström Magnusson Månsson Mårtensson Martinsson Mattsson Nilsson Norberg Nordin Nordström Nyberg Nyström Öberg Olofsson Olsson Pålsson Persson Pettersson Samuelsson Sandberg Sandström Sjöberg Sjögren Söderberg Ström Strömberg Sundberg Svensson Viklund Wallin Wikström"
);
const NORWEGIAN: Pool = P(
  "Anders Andreas Bjørn Christian Christoffer Daniel Eirik Emil Erik Espen Eskil Even Fredrik Geir Håkon Halvor Håvard Henrik Ivar Jakob Jan Joakim Jon Jonas Kenneth Kim Kjetil Kristian Kristoffer Lars Magnus Marius Markus Martin Mathias Morten Nikolai Odin Ola Ole Olav Oskar Per Petter Robin Rune Sander Sebastian Sigurd Simen Sindre Sondre Stian Svein Terje Thomas Tobias Tor Tore Trond Truls Vegard Vidar",
  "Amalie Andrea Anette Anne Astrid Camilla Caroline Cathrine Elise Emilie Frida Hanne Hege Heidi Helene Henriette Ida Ingrid Ingvild Julie Kaja Karoline Kristin Lene Line Linn Malin Maren Maria Marianne Marie Marit Marte Martine Mathilde Nora Oda Ragnhild Siri Silje Sofie Solveig Stine Thea Tone Tonje Tuva Vilde",
  "Aas Aasen Amundsen Andersen Andreassen Antonsen Arnesen Aune Bakke Bakken Berg Berge Berntsen Bjerke Bø Bøe Brekke Dahl Dahle Dale Edvardsen Eide Ellingsen Engen Eriksen Evensen Fjeld Fossum Fredriksen Gulbrandsen Gundersen Hagen Halvorsen Hansen Haug Hauge Haugen Haugland Hegge Helgesen Helland Henriksen Holm Hovland Isaksen Iversen Jacobsen Jensen Johannessen Johansen Johnsen Karlsen Kristiansen Kristoffersen Knutsen Larsen Lie Lien Lund Lunde Martinsen Mathisen Mikkelsen Moen Myhre Myklebust Nilsen Nordby Nygård Olsen Paulsen Pedersen Pettersen Rasmussen Rønning Ruud Sæther Sandvik Simonsen Sivertsen Skaar Solberg Solheim Sørensen Strand Strøm Sunde Svendsen Tangen Teigen Thorsen Tveit Tveiten Ulriksen Vik Vold Wold"
);
const DANISH: Pool = P(
  "Anders Andreas Asger Benjamin Bjarke Bo Brian Casper Christian Christoffer Claus Daniel Emil Frederik Gustav Hans Henrik Jacob Jakob Jens Jeppe Jesper Joachim Jonas Jonathan Kasper Kim Klaus Kristian Lars Lasse Lucas Mads Magnus Malthe Marcus Mark Martin Mathias Michael Mikkel Mikael Morten Nicklas Nicolai Niels Oliver Oscar Patrick Peter Philip Rasmus Rune Sebastian Simon Søren Steffen Thomas Tobias Troels Victor",
  "Amalie Anja Anna Anne Camilla Caroline Cecilie Christina Clara Ditte Emilie Emma Freja Frederikke Heidi Ida Isabella Josefine Julie Karen Katrine Kirstine Laura Lea Lærke Louise Maja Maria Marie Mathilde Mette Mia Michelle Nanna Nicoline Pernille Rikke Sara Signe Simone Sofie Stine Trine Victoria",
  "Andersen Andreasen Bach Bak Bang Bech Bertelsen Bjerre Brandt Bruun Buch Carlsen Christensen Christiansen Clausen Dahl Dalgaard Damgaard Danielsen Eriksen Fischer Frandsen Frederiksen Friis Gregersen Hansen Hedegaard Henriksen Hermansen Hoffmann Holm Holst Iversen Jacobsen Jakobsen Jensen Jeppesen Jepsen Jespersen Jessen Johansen Johnsen Jørgensen Juhl Justesen Karlsen Kjær Kjeldsen Knudsen Koch Kristensen Kristiansen Krogh Larsen Lassen Lauridsen Laursen Lauritsen Lind Lorenzen Lund Madsen Markussen Mathiesen Mikkelsen Mogensen Møller Mortensen Nielsen Nissen Nørgaard Olesen Olsen Overgaard Paulsen Pedersen Petersen Poulsen Rasmussen Ravn Riis Schmidt Schou Simonsen Skov Søgaard Søndergaard Sørensen Steffensen Svendsen Thomsen Thygesen Toft Vestergaard Villadsen Winther"
);
const FINNISH: Pool = P(
  "Aleksi Antti Ari Arttu Eero Eetu Elias Henri Ilkka Jaakko Jani Janne Jarkko Jere Jesse Joni Joonas Juha Juho Juuso Kalle Kari Kimmo Lauri Markus Matias Matti Mika Mikko Miro Niko Olli Onni Oskari Otto Pasi Patrik Pekka Petri Riku Roope Sami Samu Samuli Santeri Severi Tapio Teemu Tero Timo Tommi Toni Topi Tuomas Valtteri Veeti Vesa Vili Ville",
  "Aino Anna Anni Elina Ella Emilia Emmi Essi Eveliina Hanna Heidi Helmi Henna Iida Ilona Jenna Jenni Johanna Julia Kaisa Katja Katri Krista Laura Maija Mari Maria Marika Minna Mira Niina Noora Oona Pinja Riikka Roosa Saana Sanna Sara Satu Siiri Sini Sofia Suvi Taru Tiina Tuuli Veera Venla",
  "Aalto Aaltonen Ahonen Anttila Haapala Hakala Halonen Hämäläinen Hänninen Heikkilä Heikkinen Heinonen Hiltunen Hirvonen Huttunen Ikonen Jääskeläinen Järvinen Jokinen Kallio Kangas Karjalainen Kärkkäinen Karppinen Kauppinen Kemppainen Kettunen Kinnunen Kivelä Koivisto Kokkonen Korhonen Koskinen Kosonen Kukkonen Laakso Laaksonen Lahtinen Laine Laitinen Lappalainen Lehtinen Lehto Lehtonen Leinonen Leppänen Lipponen Luoma Mäkelä Mäkinen Makkonen Manninen Mattila Miettinen Moilanen Mustonen Nevalainen Niemi Nieminen Niskanen Nurmi Nykänen Ojala Oksanen Paananen Partanen Peltola Peltonen Pesonen Pitkänen Pulkkinen Rantala Rantanen Räsänen Rautiainen Saari Saarinen Salmela Salminen Salo Salonen Savolainen Seppälä Sillanpää Suominen Tiainen Tikkanen Timonen Toivonen Tuominen Turunen Uusitalo Vainio Väisänen Virtanen Ylönen"
);
const ICELANDIC: Pool = P(
  "Andri Ari Arnar Árni Aron Atli Baldur Birgir Birkir Bjarki Bjarni Björn Dagur Daníel Davíð Egill Einar Eiríkur Elías Emil Freyr Friðrik Gísli Guðmundur Hafþór Halldór Haukur Helgi Hilmar Hlynur Hörður Ingi Ísak Jóhann Jökull Jón Kári Kjartan Kristján Kristófer Logi Magnús Matthías Óðinn Ólafur Óskar Páll Pétur Ragnar Róbert Sigurður Sindri Stefán Sveinn Sverrir Tómas Þór Þorsteinn",
  "Anna Arna Ásta Birta Björk Brynja Edda Elín Elísabet Embla Erla Eva Freyja Guðrún Harpa Hekla Helga Hildur Ingibjörg Íris Jóhanna Katla Katrín Kristín Lilja Margrét María Ragnheiður Rakel Sigríður Sigrún Sóley Sólveig Steinunn Sunna Svala Telma Unnur Þórdís",
  "Arnarson Árnason Atlason Baldursson Bjarnason Björnsson Einarsson Eiríksson Gíslason Guðjónsson Guðmundsson Gunnarsson Halldórsson Haraldsson Hauksson Helgason Hilmarsson Ingason Ingvarsson Jóhannesson Jóhannsson Jónasson Jónsson Karlsson Kjartansson Kristinsson Kristjánsson Magnússon Ólafsson Óskarsson Pálsson Pétursson Ragnarsson Sigurðsson Stefánsson Sveinsson Sverrisson Tómasson Valsson Þórðarson Þorsteinsson Ægisson"
);
const ITALIAN: Pool = P(
  "Alberto Alessandro Alessio Alex Andrea Angelo Antonio Carlo Christian Claudio Cristian Daniele Dario Davide Diego Domenico Edoardo Emanuele Enrico Fabio Fabrizio Federico Filippo Francesco Gabriele Giacomo Gianluca Gianmarco Giorgio Giovanni Giulio Giuseppe Ivan Jacopo Leonardo Lorenzo Luca Luigi Manuel Marco Mario Massimo Matteo Mattia Mauro Maurizio Michele Mirko Nicola Nicolò Paolo Pasquale Pierluigi Pietro Raffaele Riccardo Roberto Rocco Salvatore Samuele Simone Stefano Tommaso Umberto Valerio Vincenzo Vito",
  "Alessandra Alessia Alice Angela Anna Arianna Asia Aurora Beatrice Benedetta Bianca Camilla Carla Carlotta Caterina Chiara Claudia Cristina Debora Elena Eleonora Elisa Erika Federica Francesca Gaia Giada Ginevra Giorgia Giulia Greta Ilaria Irene Laura Letizia Linda Lucia Ludovica Marta Martina Michela Monica Nicole Noemi Paola Rebecca Roberta Sabrina Sara Serena Silvia Simona Sofia Valentina Valeria Vanessa Veronica Viola Vittoria",
  "Amato Barbieri Barone Basile Battaglia Bellini Benedetti Bernardi Bianchi Bianco Bruno Capasso Caputo Carbone Caruso Castelli Cattaneo Cirillo Colombo Conte Conti Coppola Costa D'Agostino D'Amico D'Angelo De_Angelis De_Luca De_Marco De_Rosa De_Santis Di_Lorenzo Donati Esposito Fabbri Farina Ferrara Ferrari Ferraro Ferretti Ferri Fiore Fontana Franco Fusco Galli Gallo Gatti Gentile Giordano Giorgi Giuliani Grassi Grasso Grimaldi Guerra Guidi Iannone Leone Lombardi Lombardo Longo Mancini Mariani Marini Marino Marra Martinelli Martini Martino Mazza Messina Milani Monti Morelli Moretti Napolitano Negri Orlando Pagano Palmieri Palumbo Parisi Pellegrini Pellegrino Piras Poli Ricci Rinaldi Riva Rizzi Rizzo Romano Rossetti Rossi Ruggiero Russo Sala Salerno Sanna Santini Santoro Serra Silvestri Sorrentino Testa Valentini Villa Vitale Vitali"
);
const GREEK: Pool = P(
  "Alexandros Anastasios Andreas Angelos Antonis Apostolos Aris Charalampos Christos Dimitris Efthymis Fotis Giannis Giorgos Ilias Kostas Kyriakos Lefteris Leonidas Manolis Marios Michalis Nektarios Nikos Orestis Panagiotis Panos Pavlos Petros Sotiris Spyros Stathis Stavros Stefanos Stelios Thanasis Theodoros Thodoris Vangelis Vasilis Zisis",
  "Aikaterini Alexandra Anastasia Anna Anthi Chrysa Danai Despina Dimitra Eirini Eleftheria Eleni Evangelia Foteini Georgia Ioanna Katerina Konstantina Magda Maria Marina Paraskevi Sofia Stella Vasiliki Zoi",
  "Alexiou Anagnostou Angelopoulos Antoniou Apostolou Argyriou Athanasiou Chatzis Christodoulou Dimitriou Dimopoulos Economou Fotopoulos Galanis Georgiadis Georgiou Giannakis Giannopoulos Ioannidis Ioannou Kalogeropoulos Karagiannis Karamanos Karras Kokkinos Konstantinidis Kostopoulos Koutsoukis Kyriakidis Lambrou Lekkas Makris Manolas Markou Mavridis Mavros Michailidis Mitropoulos Nikolaidis Nikolaou Oikonomou Panagiotou Papadakis Papadimitriou Papadopoulos Papageorgiou Papanikolaou Pappas Pavlidis Petridis Petrou Raptis Samaras Sideris Sotiropoulos Spanos Stavrou Stefanidis Theodorou Triantafyllou Tsakiris Vasileiou Vlachos Xenakis Zafeiris Zervas"
);

// ---------- Eastern Europe ----------

const RUSSIAN: Pool = P(
  "Aleksandr Aleksei Anatoly Andrei Anton Arkady Artem Artur Bogdan Boris Danil Denis Dmitri Eduard Egor Fedor Gennady Georgy Gleb Grigory Igor Ilya Ivan Kirill Konstantin Leonid Lev Maksim Mark Matvei Mikhail Nikita Nikolai Oleg Pavel Pyotr Rodion Roman Ruslan Savely Semyon Sergei Stanislav Stepan Timofey Timur Vadim Valentin Valery Vasily Viktor Vitaly Vladimir Vladislav Vyacheslav Yaroslav Yegor Yevgeny Yuri Zakhar",
  "Alena Alina Alisa Alla Anastasia Anna Darya Diana Ekaterina Elena Elizaveta Evgenia Galina Irina Karina Kira Kristina Ksenia Larisa Lyudmila Lyubov Margarita Maria Marina Nadezhda Natalia Nina Oksana Olesya Olga Polina Sofia Svetlana Tamara Tatiana Uliana Valentina Valeria Vera Veronika Viktoria Yana Yulia Zhanna",
  "Abramov Afanasyev Agafonov Aksyonov Aleksandrov Alekseev Andreev Anisimov Antonov Arkhipov Artemyev Baranov Belousov Belov Belyaev Blinov Bobrov Bogdanov Bolshakov Borisov Burov Bykov Chernov Chistyakov Danilov Davydov Demidov Denisov Dmitriev Dorofeev Drozdov Efimov Egorov Ermakov Ershov Evdokimov Fedorov Filatov Filippov Fomin Frolov Galkin Gavrilov Gerasimov Golovin Golubev Gorbunov Gordeev Grachev Grigoriev Gromov Gurov Gusev Ignatyev Ilyin Isakov Ivanov Kalinin Karpov Kazakov Kirillov Kiselev Klimov Kolesnikov Komarov Kondratiev Konovalov Kornilov Korolev Kostin Kovalev Kozlov Krasnov Krylov Kryukov Kudryavtsev Kulikov Kuznetsov Kuzmin Lapin Larionov Lavrentyev Lazarev Lebedev Loginov Lukin Makarov Maksimov Malakhov Markov Martynov Maslov Matveev Medvedev Melnikov Merkulov Mikhailov Mironov Moiseev Morozov Muravyov Naumov Nazarov Nechaev Nesterov Nikiforov Nikitin Nikolaev Novikov Orlov Osipov Ovchinnikov Panov Pavlov Petrov Platonov Polyakov Ponomarev Popov Potapov Prokhorov Rodionov Rogov Romanov Rozhkov Rusakov Ryabov Rybakov Samoilov Savelyev Sazonov Semenov Sergeev Serov Shcherbakov Shestakov Shirokov Sidorov Simonov Sitnikov Smirnov Sobolev Sokolov Solovyov Sorokin Stepanov Strelkov Subbotin Suvorov Sysoev Tarasov Terentyev Tikhonov Timofeev Titov Tretyakov Trofimov Tsvetkov Ustinov Uvarov Vasiliev Vinogradov Vlasov Vladimirov Volkov Vorobyov Voronov Yakovlev Yefremov Zaitsev Zakharov Zhdanov Zhukov Zimin Zotov Zuev"
);
const UKRAINIAN: Pool = P(
  "Anatoliy Andriy Anton Artem Artur Bohdan Danylo Denys Dmytro Eduard Fedir Hryhoriy Ihor Illia Ivan Kyrylo Leonid Maksym Marko Mykhailo Mykola Mykyta Nazar Oleh Oleksandr Oleksiy Orest Ostap Pavlo Petro Roman Ruslan Sviatoslav Serhiy Stanislav Stepan Taras Tymofiy Vadym Valentyn Valeriy Vasyl Viktor Vitaliy Vladyslav Volodymyr Vyacheslav Yaroslav Yevhen Yuriy Zakhar",
  "Alina Anastasiya Anna Bohdana Daryna Halyna Hanna Inna Iryna Kateryna Khrystyna Lesya Liliya Lyudmyla Marharyta Mariya Maryna Myroslava Nataliya Oksana Oleksandra Olena Olha Solomiya Svitlana Tetiana Valeriya Viktoriya Yana Yevheniya Yuliya Zlata",
  "Babenko Bilyk Bodnar Bohdanenko Boiko Bondar Bondarchuk Bondarenko Budko Chernenko Chornyi Danylenko Demchenko Didenko Doroshenko Dovbush Dovzhenko Fedorenko Havrylenko Havryliuk Honchar Honcharenko Honcharuk Horbatenko Hrytsenko Ivashchenko Kharchenko Klymenko Kobzar Kolisnyk Kolomiets Kovalchuk Kovalenko Kovtun Kozak Kravchenko Kravchuk Kravets Kryvenko Kuchma Kulyk Kushnir Kuzmenko Lazarenko Levchenko Lysenko Lytvyn Lytvynenko Marchenko Marchuk Martyniuk Melnychuk Melnyk Moroz Mykhailenko Nazarenko Nechyporenko Oliinyk Onyshchenko Ostapenko Palamarchuk Panasiuk Panchenko Pavlenko Pavliuk Petrenko Pidhirnyi Polishchuk Ponomarenko Prokopenko Prykhodko Radchenko Romaniuk Romanenko Rudenko Savchenko Savchuk Semenchenko Shapoval Sheremet Shevchuk Shvets Sydorenko Symonenko Tarasenko Tkach Tkachenko Tkachuk Tymoshchuk Vakulenko Vasylenko Vlasenko Vovk Yaremchuk Yatsenko Yurchenko Zakharchenko Zinchenko"
);
const BELARUSIAN: Pool = P(
  "Aliaksandr Aliaksei Andrei Anton Artsiom Dzianis Dzmitry Eduard Hleb Ihar Illia Ivan Kiryl Kanstantsin Maksim Mikalai Mikita Pavel Piotr Raman Ruslan Siarhei Stanislau Uladzimir Uladzislau Vadzim Vasil Viachaslau Viktar Vital Yahor Yauheni Yury",
  "Alena Alina Anastasiya Darya Hanna Iryna Katsiaryna Kseniya Maryia Maryna Nadzeya Nastassia Natallia Tatsiana Volha Yuliya",
  "Astapenka Babrou Baranouski Barysevich Belavusau Bohdan Dashkevich Drozd Dubovik Haurylenka Hryshchanka Ivanou Kachan Karaliou Karpovich Kavaliou Kazak Kazlou Klimovich Kot Kuchynski Lapitski Liavonau Lukashevich Makarevich Marozau Matskevich Mikhalevich Novik Paulau Pashkevich Piatrouski Radzko Savitski Shpak Sidarenka Sinkevich Stankevich Tarasevich Vasileuski Yankouski Yermakou Zhuk Zhukouski"
);
const CAUCASUS: Pool = P(
  "Abakar Abdul Abdulla Abdurakhman Abubakar Akhmad Akhmed Alibek Alikhan Alim Amir Anzor Arsen Artur Aslan Aslanbek Astemir Bekkhan Beslan Biyarslan Chermen Dagir Daud Dzhabrail Dzhambulat Gadzhi Gadzhimurad Gamzat Garun Gasan Ibragim Imam Isa Islam Ismail Kamil Kazbek Khalid Khasan Khusein Lom-Ali Magomed Makhmud Malik Mansur Marat Movsar Murad Murat Muslim Nariman Omar Osman Radzhab Ramazan Ramzan Rasul Rizvan Rustam Ruslan Said Salman Shamil Soslan Sultan Tagir Tamerlan Timur Turpal Umar Uruzmag Usman Vakha Visita Yunus Yusup Zaur Zaurbek Zelimkhan",
  "Aishat Aminat Asiyat Elina Fatima Khadizhat Kheda Laura Luiza Madina Makka Malika Mariyam Marzhanat Medni Milana Patimat Raisa Saida Salimat Tamila Zalina Zamira Zarema Zarina Zukhra",
  "Abakarov Abasov Abdulaev Abdulatipov Abdulkadirov Abdulmuslimov Abdurakhmanov Abdusalamov Abukarov Akhmatov Akhmedov Aliev Alibekov Alikhanov Aliskerov Amaev Amirov Arsanov Askerov Aslanov Asvarov Bagomedov Baisangurov Batirov Batukaev Bekov Bersanov Biboulatov Chagaev Chimaev Dadaev Dagaev Daudov Dzhabrailov Dzhamalov Dzhanaev Dzhioev Eldarov Elmurzaev Emeev Gadzhiev Gadzhimagomedov Gamidov Gamzatov Gaziev Gimbatov Goitiev Idrisov Ibragimov Isaev Islamov Ismailov Kadiev Kamilov Kantemirov Kaziev Kerimov Khadzhiev Khalidov Khamidov Khasanov Khasbulatov Khizriev Kurbanov Kurbanismailov Magomaev Magomadov Magomedaliev Magomedkerimov Magomedov Mamaev Mamedov Mashukov Mirzaev Murtazaliev Musaev Musalaev Muslimov Mutalibov Mutaev Nasrudinov Nasukhanov Nurudinov Omarov Osmanov Radzhabov Ramazanov Ramzanov Rasulov Saidov Salamov Salikhov Shakhbanov Shabanov Shikhshabekov Suleymanov Tagirov Tibilov Tsarukaev Tsurov Tumenov Ubaydullaev Ustarkhanov Yakhyaev Yandiev Yunusov Yusupov Zakaev Zubairaev"
);
const POLISH: Pool = P(
  "Adam Adrian Aleksander Andrzej Arkadiusz Artur Bartłomiej Bartosz Błażej Cezary Damian Daniel Dariusz Dawid Dominik Emil Eryk Filip Gracjan Grzegorz Hubert Igor Jacek Jakub Jan Jarosław Kacper Kamil Karol Konrad Krystian Krzysztof Łukasz Maciej Marcin Marek Mariusz Mateusz Michał Mikołaj Norbert Oskar Patryk Paweł Piotr Przemysław Radosław Rafał Robert Roman Sebastian Sławomir Szymon Tomasz Wiktor Witold Wojciech Zbigniew",
  "Agata Agnieszka Aleksandra Alicja Aneta Anna Barbara Beata Dominika Dorota Edyta Emilia Ewa Ewelina Gabriela Hanna Iga Izabela Joanna Julia Justyna Kamila Karolina Katarzyna Kinga Klaudia Magdalena Maja Małgorzata Maria Marta Martyna Milena Monika Natalia Oliwia Patrycja Paulina Renata Sandra Sylwia Urszula Weronika Wiktoria Zofia Zuzanna",
  "Adamczyk Adamski Andrzejewski Banaś Baran Baranowski Bielecki Błaszczyk Borkowski Borowski Brzeziński Chmielewski Cieślak Czarnecki Czerwiński Dąbrowski Domański Duda Dudek Filipiak Gajewski Głowacki Górski Grabowski Jabłoński Jakubowski Janik Jankowski Jasiński Jaworski Kaczmarek Kalinowski Kamiński Karpiński Kaźmierczak Kołodziej Kowalczyk Kowalewski Kowalski Kozłowski Krajewski Krawczyk Król Krupa Kubiak Kucharski Kwiatkowski Laskowski Leśniak Lewandowski Lis Maciejewski Majewski Makowski Malinowski Marciniak Markowski Mazur Mazurek Michalak Michalski Mikołajczyk Mroz Nowacki Nowak Nowakowski Nowicki Olszewski Orłowski Pawlak Pawłowski Pietrzak Piotrowski Przybylski Rutkowski Sadowski Sawicki Sikora Sikorski Sobczak Sokołowski Stankiewicz Stępień Szczepański Szewczyk Szulc Szymański Szymczak Tomaszewski Urbański Walczak Wasilewski Wieczorek Wilk Wiśniewski Witkowski Włodarczyk Wójcik Woźniak Wróbel Wróblewski Wysocki Zając Zakrzewski Zalewski Zawadzki Zieliński Ziółkowski"
);
const CZECH: Pool = P(
  "Adam Aleš Antonín Bohumil Dalibor Daniel David Denis Dominik Erik Filip Hynek Ivan Jakub Jan Jaromír Jaroslav Jiří Josef Kamil Karel Kryštof Ladislav Leoš Libor Lubomír Luboš Lukáš Marek Martin Matěj Matyáš Michal Milan Miloslav Miroslav Ondřej Patrik Pavel Petr Radek Radim Roman Rostislav Šimon Štěpán Tomáš Václav Viktor Vít Vladimír Vlastimil Vojtěch Zbyněk Zdeněk",
  "Adéla Aneta Anna Barbora Denisa Dominika Eliška Eva Hana Helena Iveta Jana Karolína Kateřina Klára Kristýna Lenka Linda Lucie Magdaléna Markéta Martina Michaela Monika Natálie Nikola Pavla Petra Renata Romana Simona Šárka Tereza Vendula Veronika Zuzana",
  "Adámek Bareš Bartoš Beneš Beran Bílek Bláha Blažek Březina Bureš Čapek Čech Čermák Černý Dostál Doležal Doubek Dušek Dvořák Fiala Fišer Hájek Hanák Havel Havlíček Holub Horák Hruška Hrubý Hynek Janda Janeček Jelínek Jírovec Ježek Kadlec Kalina Kašpar Kohout Kolář Konečný Kopecký Kos Kovář Král Kratochvíl Krejčí Kříž Kubát Kubíček Kučera Kudrna Lacina Liška Mach Macháček Malý Mareš Marek Mašek Matějka Matoušek Moravec Müller Musil Navrátil Němec Novák Novotný Palán Pavlík Pecha Pokorný Polák Pospíšil Procházka Riedl Růžička Říha Sedláček Sedlák Šimek Slavík Slezák Šmíd Soukup Souček Stejskal Štěpánek Straka Svoboda Sýkora Tichý Toman Tůma Urban Vacek Valenta Vaněk Vávra Veselý Vítek Vlček Vondra Zeman Žák"
);
const SLOVAK: Pool = P(
  "Adam Andrej Boris Branislav Daniel Dávid Dominik Dušan Erik Filip František Igor Ivan Jakub Ján Jaroslav Jozef Juraj Kristián Ladislav Ľubomír Lukáš Marek Marián Martin Matej Matúš Maroš Michal Milan Miloš Miroslav Norbert Oliver Ondrej Patrik Pavol Peter Radoslav Rastislav René Richard Róbert Roman Samuel Šimon Slavomír Stanislav Štefan Tomáš Viktor Vladimír Zdenko",
  "Alexandra Andrea Anna Barbora Daniela Dominika Eva Gabriela Ivana Jana Júlia Katarína Klaudia Kristína Lenka Lucia Mária Martina Michaela Monika Natália Nikola Petra Radka Simona Soňa Veronika Viktória Zuzana",
  "Adamčík Baláž Balog Baran Bartko Beňo Blaho Bielik Danko Daniš Dudáš Farkaš Gajdoš Greguš Hrivnák Horváth Hudák Hudec Ivanko Jakubec Jurčo Klčo Kmeť Kollár Kováč Kováčik Kríž Krajčír Kubica Lacko Lukáč Majer Marko Martinka Mihálik Mikuš Molnár Mráz Nagy Novák Oravec Ondruš Pavlík Petrík Polák Rác Sedlák Šimko Šoltés Štefánik Sokol Svitek Szabó Tóth Turčan Urban Valach Varga Vaško Zeman Žiga"
);
const SERBO_CROAT: Pool = P(
  "Aleksandar Andrija Ante Boban Bojan Boris Borna Branislav Damir Danijel Darko Dario Davor Dejan Domagoj Dragan Duje Dušan Filip Goran Hrvoje Igor Ivan Ivica Jakov Josip Jovan Karlo Krešimir Lazar Leon Luka Marin Marko Mate Matej Milan Mile Miloš Mirko Mislav Nebojša Nemanja Nenad Nikola Ognjen Pavle Petar Predrag Radovan Roko Saša Siniša Slavko Slobodan Stefan Stipe Tomislav Uroš Vedran Veljko Viktor Vladimir Vladislav Vuk Željko Zoran Zvonimir",
  "Ana Andrea Anđela Antonija Barbara Biljana Dajana Danijela Dragana Dunja Gordana Ines Iva Ivana Jasna Jelena Jovana Katarina Kristina Lana Lucija Maja Marija Marijana Marina Mia Milena Milica Mirjana Nataša Nevena Nikolina Nina Petra Sandra Sanja Sara Sonja Tamara Tea Teodora Tijana Tina Vesna Vedrana Željka",
  "Antić Babić Bakić Barišić Blažević Bogdanović Bošković Božić Bukovac Cvetković Ćosić Dimitrijević Đorđević Dragić Filipović Gajić Galić Grgić Horvat Ilić Ivanković Ivanović Janković Jokić Jović Jovanović Jurić Karić Katić Knežević Kolar Kovač Kovačević Kralj Krstić Lazarević Lazić Lončar Lovrić Lukić Mandić Marić Marinković Marković Martinović Matić Matijević Mihajlović Mijatović Milić Milinković Milošević Milovanović Mitrović Nedeljković Nikolić Novak Novaković Obradović Pavić Pavlović Perić Perković Petković Petrović Popović Radić Radovanović Rajković Ristić Šarić Savić Šimić Šimunović Simić Stanković Stanojević Stevanović Stojanović Stojković Tadić Todorović Tomašević Tomić Trajković Vasić Vidaković Vidović Vučković Vujić Vukić Vuković Zdravković Živković"
);
const BOSNIAK: Pool = P(
  "Admir Adnan Ahmed Alen Almir Amar Amer Amir Armin Benjamin Damir Denis Dino Dženan Edin Elvir Emir Enes Ermin Faruk Haris Ibrahim Ismar Jasmin Kemal Kenan Mirza Muamer Muhamed Nedim Nermin Samir Sanel Sead Semir Senad Tarik Vedad Zlatan",
  "Aida Ajla Alma Amina Amra Azra Dženana Elma Emina Hana Lamija Lejla Maida Merima Mirela Nejra Sabina Samra Selma Šejla Zerina",
  "Ahmetović Alić Avdić Bajramović Bašić Bećirović Begić Begović Delalić Delić Džafić Efendić Fazlić Ferhatović Halilović Hadžić Hasanović Hodžić Husić Ibrahimović Imamović Jusić Kadić Kahriman Karić Kovačević Kurtović Mahmutović Mehić Mehmedović Mešić Mujić Muratović Mustafić Nuhanović Omerović Osmanović Ramić Salihović Selimović Softić Suljić Tahirović Zukić"
);
const BULGARIAN: Pool = P(
  "Aleksandar Andrey Angel Anton Asen Atanas Blagoy Bogdan Boris Borislav Boyan Daniel Denislav Dimitar Emil Filip Galin Georgi Hristo Iliya Ivan Ivaylo Kaloyan Kiril Konstantin Krasimir Kristiyan Lachezar Lyubomir Martin Mihail Miroslav Momchil Nikola Nikolay Pavel Petar Plamen Radoslav Rosen Rumen Simeon Spas Stanimir Stefan Stoyan Todor Tsvetan Valentin Vasil Venelin Ventsislav Veselin Viktor Vladimir Yavor Yordan Zdravko",
  "Aleksandra Ana Boryana Daniela Desislava Diana Dimitrina Elena Elitsa Gabriela Galina Gergana Iva Ivana Kalina Kristina Lilyana Mariya Mihaela Milena Nadezhda Nikol Petya Polina Radina Ralitsa Silviya Simona Snezhana Stefani Teodora Tsvetelina Vanya Vesela Viktoriya Yoana Zornitsa",
  "Aleksandrov Andonov Andreev Angelov Antonov Apostolov Asenov Atanasov Bogdanov Borisov Boyadzhiev Boyanov Chakarov Danailov Dimitrov Dimov Dinev Dobrev Donchev Enchev Filipov Ganchev Genov Georgiev Gospodinov Grozdanov Hristov Iliev Ivanov Kalchev Kamenov Kanev Kirilov Kolev Kostadinov Kostov Kovachev Krastev Lazarov Lyubenov Manolov Marinov Markov Mihaylov Minchev Mitev Mladenov Nedelchev Nenov Nikolov Ognyanov Pavlov Penchev Petkov Petrov Popov Radev Rusev Savov Sotirov Spasov Stanchev Stankov Stefanov Stoev Stoyanov Todorov Tonchev Tsonev Tsvetanov Uzunov Valchev Vasilev Velichkov Velikov Yanev Yankov Yordanov Zahariev Zhekov Zhelev"
);
const MACEDONIAN: Pool = P(
  "Aleksandar Angel Blagoj Bojan Boban Daniel Darko Dejan Dimitar Filip Goce Goran Hristijan Igor Ilija Ivan Jovan Kire Kristijan Marjan Martin Mihail Nikola Oliver Petar Risto Saško Slavčo Stefan Stojan Toni Trajče Vasko Viktor Vlatko Zlatko Zoran",
  "Aleksandra Ana Biljana Dragana Elena Emilija Frosina Ivana Katerina Kristina Marija Marina Martina Monika Natasha Sandra Simona Sonja Vesna",
  "Angelovski Arsovski Atanasovski Blazhevski Bogdanovski Dimitrievski Dimovski Filipovski Georgievski Gjorgjievski Hristovski Iliev Ivanovski Jankovski Jovanovski Kostovski Krstevski Lazarevski Markovski Mitrevski Mladenovski Naumovski Nikolovski Pavlovski Petkovski Petrovski Popovski Ristovski Simonovski Spasovski Stefanovski Stojanovski Stojkovski Todorovski Trajkovski Velkovski Zdravkovski"
);
const ALBANIAN: Pool = P(
  "Admir Agim Agon Alban Albin Altin Amarildo Andi Arben Ardian Ardit Arian Armend Artan Arton Astrit Bardhyl Besart Besian Besnik Blerim Burim Dardan Donat Dritan Edon Enis Erion Ermal Fatmir Fatos Flamur Florian Genc Gent Gëzim Gjergj Granit Ilir Kastriot Klodian Kreshnik Kujtim Labinot Leart Liridon Lorik Luan Mërgim Orges Petrit Qendrim Rinor Shkëlzen Shpend Skënder Valon Veton Visar Xhevat",
  "Albana Alba Anila Arbnora Arta Besa Blerta Diellza Donika Drita Elira Elona Enkelejda Era Erblina Fjolla Flutura Jeta Klea Kaltrina Lindita Mimoza Mirela Rina Shpresa Teuta Vjosa",
  "Ademi Ahmeti Aliu Arifi Bajrami Bardhi Beqiri Berisha Biba Bytyqi Çela Dervishi Dushku Elezi Fejzullahu Gashi Gjoka Gjonaj Haliti Halimi Haxhiu Hoti Hoxha Hyseni Ibrahimi Islami Jashari Kadriu Kelmendi Krasniqi Kryeziu Leka Limani Lleshi Luli Marku Mehmeti Morina Muça Mustafa Muriqi Ndoj Osmani Paloka Pjetri Prifti Qerimi Rama Rexhepi Salihu Selimi Shala Shehu Shkodra Spahiu Thaçi Vata Veseli Xhafa Ymeri Zeqiri Zogaj"
);
const SLOVENE: Pool = P(
  "Aleš Aljaž Andraž Anže Blaž Bojan Boštjan Damjan David Dejan Domen Gašper Gregor Igor Jaka Jan Jernej Jure Klemen Kristjan Luka Marko Matej Matevž Matic Miha Nejc Peter Primož Rok Sašo Sebastjan Simon Tadej Tilen Tim Tomaž Uroš Urban Žan Žiga",
  "Ajda Ana Anja Barbara Eva Kaja Katarina Katja Klara Lara Lucija Maja Manca Maruša Mateja Nika Nina Petra Polona Sara Špela Tina Tjaša Urška Živa",
  "Bizjak Božič Cerar Dolenc Erjavec Furlan Golob Hočevar Horvat Hribar Jereb Kastelic Kavčič Knez Kobal Kolar Kos Kotnik Kovač Kovačič Kralj Kranjc Krajnc Lah Leban Majcen Medved Mlakar Novak Oblak Pavlič Petek Petrič Pirc Potočnik Rozman Rupnik Rus Sever Štrukelj Šuštar Tomažič Turk Vidic Vidmar Zajc Zupan Zupančič Žagar"
);
const LITHUANIAN: Pool = P(
  "Aidas Aivaras Algirdas Andrius Antanas Arnas Artūras Arvydas Audrius Aurimas Benas Dainius Darius Deividas Domantas Donatas Dovydas Edgaras Edvinas Egidijus Eimantas Ernestas Evaldas Gediminas Giedrius Gintaras Ignas Jonas Justas Karolis Kęstutis Laurynas Linas Lukas Mantas Marius Martynas Matas Mindaugas Modestas Nerijus Paulius Povilas Ričardas Rokas Romas Rytis Saulius Simonas Tadas Titas Tomas Valdas Vilius Vytautas Žilvinas Žygimantas",
  "Agnė Aistė Akvilė Aušra Austėja Birutė Daiva Edita Eglė Emilija Gabija Giedrė Goda Gintarė Ieva Indrė Inga Jolanta Jurgita Justina Karolina Kristina Laura Lina Miglė Monika Neringa Rasa Rūta Simona Skaistė Toma Ugnė Viktorija Vilma",
  "Adomaitis Baltrušaitis Balčiūnas Banys Bernotas Brazauskas Butkus Černiauskas Dambrauskas Daukantas Gudaitis Ivanauskas Jankauskas Jankevičius Jasaitis Jonaitis Juška Kairys Kaminskas Kavaliauskas Kazlauskas Klimas Kubilius Lukoševičius Mačiulis Malinauskas Matulis Mažeika Mickevičius Mikalauskas Miliauskas Morkūnas Norkus Paulauskas Petraitis Petrauskas Pocius Radzevičius Ramanauskas Rimkus Sabonis Savickas Šimkus Stankevičius Stonkus Sutkus Urbonas Vaitkus Valančiūnas Vasiliauskas Venckus Žilinskas Žukauskas"
);
const LATVIAN: Pool = P(
  "Aigars Ainārs Aivars Aleksandrs Alvis Andris Arnis Artis Artūrs Dāvis Dainis Didzis Edgars Edvīns Elvis Emīls Eriks Gatis Gints Guntis Gustavs Henrijs Ivars Jānis Jēkabs Juris Kārlis Kaspars Kristaps Lauris Māris Mārtiņš Matīss Miks Nauris Normunds Oskars Pēteris Raivis Raimonds Reinis Ričards Roberts Rihards Rolands Sandis Toms Uldis Valdis Viesturs Zigmārs",
  "Agnese Aija Anna Baiba Dace Elīna Evita Ieva Ilze Inese Inga Jana Kristīne Laura Līga Linda Liene Madara Māra Marta Santa Sintija Una Zane",
  "Āboliņš Apsītis Balodis Bērziņš Birznieks Briedis Celmiņš Dreimanis Dzenis Eglītis Freimanis Gailis Grīnbergs Jansons Kalējs Kalniņš Kārkliņš Klaviņš Krastiņš Krūmiņš Kundziņš Lapiņš Lācis Liepiņš Līdums Mednis Miķelsons Ozoliņš Ozols Pētersons Podnieks Pūce Rozentāls Roze Rudzītis Siliņš Skujiņš Sproģis Straume Strazdiņš Upītis Vanags Vilks Vītols Zariņš Zirnis Zvaigzne"
);
const ESTONIAN: Pool = P(
  "Aivar Ander Andres Andrus Ants Ardi Argo Erki Hannes Hendrik Indrek Jaak Jaan Jaanus Janar Joosep Karl Kaspar Kaur Kert Kristjan Kristo Lauri Madis Margus Mart Martin Marten Mihkel Oliver Oskar Ott Priit Raido Rain Rasmus Rauno Reigo Risto Robert Siim Silver Taavi Tanel Tarmo Tauri Toomas Uku Urmas Veiko",
  "Anneli Anu Birgit Eliise Helen Hanna Janika Kadri Kaisa Karin Katrin Kerli Kersti Kristi Laura Liis Liisa Maarika Mari Marika Merle Piret Riina Triin Triinu",
  "Aas Allik Hein Hunt Ilves Jõgi Järv Kaasik Kallas Kangur Karu Kask Kivi Koppel Kruus Kukk Kuusk Käär Laas Laur Lepik Lepp Liiv Luik Lõhmus Mägi Mets Mölder Mänd Nurk Oja Ojala Org Pärn Pihlak Põld Puusepp Raud Rebane Reinsalu Roos Rand Saar Sepp Sild Soosaar Tamm Teder Toom Tomson Uibo Vaher Vain Valk Õunapuu"
);
const ROMANIAN: Pool = P(
  "Adrian Alexandru Alin Andrei Bogdan Călin Cătălin Cezar Ciprian Claudiu Constantin Cornel Cosmin Costel Cristian Damian Daniel Dănuț Darius David Dorin Dragoș Dumitru Eduard Emil Eugen Florin Gabriel George Gheorghe Horia Ilie Ion Ionel Ionuț Iulian Laurențiu Liviu Lucian Marian Marius Mihai Mircea Nicolae Nicușor Octavian Ovidiu Paul Petru Radu Răzvan Remus Robert Sebastian Sergiu Silviu Sorin Ștefan Teodor Tiberiu Tudor Valentin Vasile Victor Viorel Vlad",
  "Adela Alexandra Alina Ana Anca Andreea Bianca Camelia Carmen Corina Cristina Daniela Denisa Diana Elena Florentina Gabriela Georgiana Iulia Ioana Laura Larisa Loredana Lucia Mădălina Maria Mihaela Mirela Monica Nicoleta Oana Paula Raluca Ramona Roxana Simona Sorina Ștefania Teodora Valentina",
  "Albu Anghel Antonescu Apostol Avram Balan Barbu Bălan Botezatu Bucur Ciobanu Cojocaru Constantin Constantinescu Costea Cozma Crăciun Cristea Dănilă Diaconu Dima Dinu Dobre Dragomir Drăghici Dumitrescu Dumitru Enache Ene Filip Florea Gheorghe Gheorghiu Grigore Iancu Ilie Ioniță Ionescu Istrate Iordache Lazăr Lungu Lupu Manea Manole Marin Marinescu Matei Mazilu Mihai Mihăilă Mocanu Moldovan Moraru Munteanu Mureșan Nedelcu Negru Nica Nicolae Niculescu Nistor Oprea Pană Paraschiv Pavel Petcu Petre Pop Popa Popescu Preda Radu Roman Rotaru Rusu Sandu Sârbu Sava Șerban Simion Stan Stanciu Stoian Stoica Suciu Tănase Toma Tudor Ungureanu Ursu Văduva Vasile Vlad Voicu Zamfir"
);
const HUNGARIAN: Pool = P(
  "Ádám Ákos András Árpád Attila Balázs Barnabás Bence Bertalan Botond Csaba Dániel Dávid Dominik Ferenc Gábor Gergő György Imre István János József Károly Kornél Kristóf Krisztián László Levente Lóránt Márk Márton Máté Mihály Miklós Milán Norbert Olivér Péter Richárd Róbert Roland Sándor Szabolcs Szilárd Tamás Tibor Viktor Vilmos Zoltán Zsolt",
  "Adrienn Ágnes Andrea Anett Anikó Anna Beáta Boglárka Dóra Dorina Edina Emese Enikő Erika Eszter Fanni Flóra Hanna Ildikó Judit Katalin Kinga Kitti Klaudia Krisztina Laura Lilla Mónika Nikolett Nóra Orsolya Petra Réka Szilvia Tímea Viktória Virág Vivien Zita Zsófia",
  "Antal Balázs Balla Balog Balogh Barta Bíró Bodnár Bogdán Borbély Boros Csonka Deák Dudás Fábián Faragó Farkas Fazekas Fehér Fekete Fodor Fülöp Gál Gáspár Gulyás Hajdu Halász Hegedűs Horváth Illés Jakab Jónás Juhász Katona Kelemen Kerekes Király Kis Kiss Kocsis Kovács Kozma Lakatos László Lengyel Lukács Magyar Major Máté Mészáros Mohácsi Molnár Nagy Nemes Németh Novák Oláh Orbán Orosz Orsós Pál Papp Pásztor Pataki Péter Pintér Rácz Sándor Simon Sipos Somogyi Soós Szabó Szalai Székely Szekeres Szilágyi Szőke Szűcs Takács Tamás Török Tóth Váradi Varga Vass Veres Vincze Virág Vörös"
);
const GEORGIAN: Pool = P(
  "Akaki Aleko Aleksandre Amiran Anzor Archil Avtandil Bachana Badri Beka Beso David Demetre Elguja Giga Giorgi Givi Gocha Guga Guram Ioseb Irakli Jaba Jano Kakha Koba Konstantine Lado Lasha Levan Luka Malkhaz Mamuka Mikheil Mirian Nika Nikoloz Nodar Nugzar Otar Paata Papuna Ramaz Rati Revaz Saba Sandro Shalva Shota Tariel Tato Temur Tengiz Tornike Vakhtang Vano Vasil Vazha Zaza Zurab",
  "Ana Diana Ekaterine Eka Elene Eteri Inga Irina Ketevan Khatia Lali Lana Lika Maia Mariam Marika Nana Natia Nato Nini Nino Nutsa Rusudan Salome Sopho Tamar Tamta Tatia Tea Teona Tinatin",
  "Abashidze Abuladze Adamia Akhalaia Alavidze Arabuli Asatiani Baratashvili Barbakadze Basilashvili Bekauri Beridze Bliadze Bregvadze Chachava Chikovani Chikhladze Chincharauli Chkheidze Chubinidze Dolidze Dzneladze Eliava Gabunia Gagua Gelashvili Gelovani Geladze Gigauri Gogichaishvili Gogia Gogoladze Gogua Gurgenidze Guruli Iashvili Imnadze Iosava Ivanishvili Jajanidze Janashia Japaridze Jikia Kakabadze Kakauridze Kapanadze Kavelashvili Kavtaradze Kenchadze Khachidze Kharaishvili Khizanishvili Khurtsidze Khutsishvili Kiknadze Kobakhidze Kobalia Kurdadze Kvantaliani Kvirikashvili Kviria Lashkhi Lobzhanidze Lomidze Lortkipanidze Maisuradze Makharadze Manjgaladze Matiashvili Mchedlidze Melikidze Meskhi Metreveli Mikadze Mikautadze Mikeladze Nadiradze Natroshvili Nemsadze Nozadze Okropiridze Papashvili Pipia Rukhadze Sanikidze Sharashenidze Shavadze Shengelia Sikharulidze Svanidze Tabatadze Tatishvili Tchanturia Tsereteli Tsiklauri Tskhadadze Tsulukidze Turashvili Tvalavadze Vashakidze Zhvania Zoidze"
);
const ARMENIAN: Pool = P(
  "Albert Andranik Ara Aram Armen Arman Arsen Artak Artur Artyom Ashot Avetik Davit Edgar Eduard Erik Gagik Garik Gegham Gevorg Gor Grigor Hakob Hamlet Harutyun Hayk Henrik Hovhannes Hrant Karapet Karen Khachik Levon Manvel Mher Mihran Mkrtich Narek Norayr Razmik Ruben Samvel Sargis Sevak Suren Tigran Vahagn Vahan Vahe Vardan Vazgen Vigen Volodya Yervand Zaven Zhirayr",
  "Ani Anahit Anna Arev Armine Arpi Astghik Diana Gayane Gohar Hasmik Hripsime Kristine Lilit Lusine Mane Mariam Marine Meri Milena Nane Nare Narine Nune Ruzanna Satenik Siranush Sona Syuzanna Tatevik Varduhi Zara",
  "Abrahamyan Aghajanyan Aleksanyan Alaverdyan Amiryan Antonyan Arakelyan Asatryan Atabekyan Avagyan Avanesyan Avetisyan Ayvazyan Babayan Baghdasaryan Barseghyan Danielyan Davtyan Dilanyan Gabrielyan Galstyan Gasparyan Gevorgyan Ghazaryan Ghukasyan Grigoryan Hakobyan Hambardzumyan Harutyunyan Hayrapetyan Hovakimyan Hovhannisyan Hovsepyan Israelyan Karapetyan Khachatryan Kirakosyan Kocharyan Malkhasyan Manukyan Margaryan Markaryan Martirosyan Melikyan Melkonyan Mikaelyan Minasyan Mirzoyan Mkhitaryan Mkrtchyan Movsisyan Muradyan Nazaryan Nersisyan Papikyan Petrosyan Pogosyan Poghosyan Safaryan Sahakyan Sargsyan Simonyan Stepanyan Tadevosyan Ter-Petrosyan Tonoyan Torosyan Tovmasyan Tumanyan Vardanyan Yeghiazaryan Yeritsyan Zakaryan Zohrabyan"
);
const AZERI: Pool = P(
  "Abbas Agil Ahmad Akif Ali Alvin Anar Araz Asif Azer Bahruz Elchin Eldar Elmir Elnur Elshan Elvin Emin Emil Farid Fuad Hasan Heydar Huseyn Ibrahim Ilgar Ilkin Ismayil Javid Kamran Kanan Mahir Mammad Mirza Murad Natig Nijat Orkhan Parviz Ramil Ramin Rashad Rauf Rovshan Rufat Ruslan Rustam Sabir Samir Sarkhan Shahin Tabriz Tahir Teymur Tofig Togrul Tural Vagif Vugar Vusal Yusif Zaur",
  "Afag Aida Aygun Aynur Aysel Ayten Chinara Elnara Fidan Gulnar Gunay Irada Jala Kamala Lala Leyla Narmin Nargiz Nigar Parvana Sabina Samira Sevda Sevinj Turana Ulviyya Vusala Zahra",
  "Abbasov Abdullayev Aghayev Ahmadov Alakbarov Aliyev Allahverdiyev Asadov Asgarov Babayev Bagirov Bayramov Dadashov Eyvazov Farajov Garayev Gasimov Guliyev Hajiyev Hasanov Heydarov Humbatov Huseynov Ibrahimov Ismayilov Jafarov Karimov Khalilov Maharramov Mahmudov Mammadli Mammadov Mammadzade Mirzayev Mustafayev Musayev Nabiyev Najafov Nasibov Nuriyev Novruzov Orujov Pashayev Rahimov Rasulov Rustamov Rzayev Sadigov Safarov Salimov Shahverdiyev Shirinov Suleymanov Tagiyev Valiyev Veliyev Yusifov Zeynalov"
);

// ---------- Central Asia ----------

const KAZAKH: Pool = P(
  "Abzal Adil Aibek Aidos Aidyn Alibek Almas Anuar Ardak Arman Askar Asylbek Azamat Baurzhan Beibut Bekarys Bekzat Berik Bolat Damir Daniyar Daulet Dauren Dias Dinmukhamed Eldos Erkebulan Galym Ilyas Kairat Kanat Kuanysh Madi Maksat Marat Meirambek Miras Nariman Nurbol Nurlan Nursultan Nurzhan Olzhas Rakhat Rinat Ruslan Saken Samat Sanzhar Serik Sultan Talgat Temirlan Timur Yerassyl Yerbol Yerkin Yerlan Yermek Zhandos Zhanibek Zhasulan Zhomart",
  "Aigerim Ainur Akmaral Aliya Altynai Aruzhan Asel Asem Ayazhan Balzhan Dana Dinara Gulnaz Indira Kamila Laura Madina Moldir Nazerke Nazym Perizat Saltanat Sholpan Symbat Togzhan Zarina Zhanar Zhansaya",
  "Abdrakhmanov Abenov Abilov Aitbayev Akhmetov Akhmetzhanov Alimbekov Alpysbayev Amanov Amirov Askarov Auezov Baibekov Baizhanov Beisenov Bekmukhambetov Dosmagambetov Duisenov Dzhaksybekov Ermekov Iskakov Issabekov Kaliyev Kassymov Kenzhebayev Khassenov Kozhakhmetov Kuanyshev Mukanov Mukhametzhanov Nurgaliyev Nurlanov Nurmukhambetov Omarov Ospanov Rakhimov Sadvakasov Sadykov Saparov Sarsenbayev Satybaldiyev Seitkali Serikov Smagulov Suleimenov Sultanov Tleubayev Toktarov Tulegenov Umarov Utegenov Yergaliyev Yesenov Zhakupov Zhaksylykov Zhanabayev Zhumabayev Zhunussov Zhussupov"
);
const KYRGYZ: Pool = P(
  "Adilet Aibek Azamat Azat Bakyt Bekbolot Bektur Chyngyz Daniyar Eldar Emil Erlan Ermek Iskender Islambek Kanybek Kubanych Kubat Kylychbek Maksat Manas Melis Mirlan Nurbek Nurlan Nursultan Omurbek Rustam Ruslan Salamat Samat Taalai Talant Temirlan Tilek Ulan Uran Urmat Zhanybek Zhoodar",
  "Aigul Ainura Aizada Aliman Altynai Begimai Cholpon Elnura Gulzat Jamilya Kunduz Meerim Nargiza Nurzat Perizat Saikal Zhyldyz",
  "Abdykalykov Abdyldaev Akmatov Alymkulov Asanbekov Asanov Asylbekov Bakirov Beishenaliev Beishenbekov Bolotbekov Dzhumabaev Dzhumaliev Dzhunushaliev Egemberdiev Ibraimov Isakov Ismailov Kadyraliev Kasymbekov Kudaibergenov Kurmanbekov Mamytov Mambetov Moldobaev Mukambetov Nurmatov Omurbekov Orozbaev Orozbekov Osmonov Sadykov Saparbaev Satybaldiev Shabdanov Sydykbekov Sydykov Toktogulov Tokonov Turgunbaev Usubaliev Zhakypov Zhumagulov"
);
const UZBEK: Pool = P(
  "Abdulaziz Abror Akmal Alisher Anvar Azamat Aziz Azizbek Bakhodir Bekzod Botir Bunyod Davron Dilshod Doniyor Elyor Farkhod Fazliddin Ikrom Islom Jakhongir Jamshid Jasur Javokhir Khurshid Khusan Komil Laziz Mirjalol Murod Nodir Odil Otabek Oybek Ravshan Rustam Sanjar Sardor Shakhzod Sherzod Shokhrukh Shukhrat Temur Ulugbek Umid Valijon Zafar Ziyod",
  "Aziza Barno Dildora Dilfuza Dilnoza Feruza Gulchehra Gulnora Iroda Kamola Lola Madina Malika Munisa Nargiza Nigora Nilufar Nodira Ozoda Sabina Sevara Shakhnoza Umida Zarina Zulfiya",
  "Abdukadirov Abdullaev Abdurakhimov Abdurakhmonov Akhmedov Akramov Alimov Aminov Ashurov Azimov Bakirov Boltaev Choriev Egamberdiev Ergashev Eshonkulov Fayzullaev Gafurov Ganiev Hakimov Hamidov Hamroev Hasanov Haydarov Holmatov Ibragimov Ismoilov Isroilov Jalolov Juraev Kadirov Kamolov Karimov Khodjaev Khudoyberdiev Kurbanov Mahmudov Mamadaliev Mamatov Mirzaev Mukhammadiev Muminov Murodov Musaev Nabiev Nazarov Normatov Nosirov Nuriddinov Olimov Ortikov Pulatov Rahimov Rashidov Ruziev Saidov Sattorov Sharipov Shodiev Sobirov Sodikov Soliev Sultonov Tashmatov Toshpulatov Turdiev Tursunov Umarov Usmonov Valiev Yakubov Yuldashev Yusupov Zokirov"
);
const TURKMEN: Pool = P(
  "Atamyrat Begench Berdi Dovlet Guvanch Kakajan Maksat Merdan Myrat Nazar Ovez Rejep Rovshen Serdar Suleyman Vepa Yazmyrat",
  "Aygul Bahar Gozel Jemal Maral Mahri Ogulgerek Selbi",
  "Amanov Annayev Atayev Berdiyev Durdyyev Garajayev Geldiyev Gurbanov Hojayev Hydyrov Ilyasov Kakabayev Meredov Myradov Nuryyev Orazov Rejepov Saparov Soltanov Yazmyradov"
);
const TAJIK: Pool = P(
  "Alijon Amir Anushervon Bakhtiyor Behruz Dilshod Emomali Farhod Faridun Farrukh Firdavs Firuz Idris Ismoil Jamshed Khurshed Komron Manuchehr Mehrob Muhammadjon Nuriddin Parviz Rustam Saidali Shahrom Siyovush Sorbon Suhrob Umed Zafar",
  "Dilafruz Farzona Gulnora Malika Manizha Mehrona Munira Nigina Parvina Sitora Takhmina Zarina",
  "Abdulloev Ashurov Boboev Davlatov Emomov Gafforov Hakimov Hasanov Ibrohimov Ismoilov Jabborov Juraev Kabirov Karimov Khudoydodov Mahmadaliev Mirzoev Murodov Nabiev Nazarov Nazriev Odinaev Olimov Qurbonov Rahimov Rahmonov Rajabov Safarov Saidov Sharifzoda Sharipov Shoev Tabarov Umarov Valizoda Yusufzoda Zoirov"
);

// ---------- the Middle East and South Asia ----------

const PERSIAN: Pool = P(
  "Abbas Abolfazl Ahmad Ali Alireza Amin Amir Amirhossein Arash Ardeshir Aria Arman Ashkan Babak Behnam Behrouz Behzad Bijan Dariush Davood Ebrahim Ehsan Erfan Farhad Farshad Farzad Hadi Hamid Hassan Hessam Hossein Iman Javad Kamran Kaveh Keyvan Kian Kourosh Majid Masoud Mehdi Meysam Milad Mohammad Mohsen Mojtaba Morteza Mostafa Nader Navid Nima Omid Parham Parviz Pejman Pouya Ramin Reza Rouzbeh Saeed Sajjad Saman Shahin Siavash Sina Soheil Vahid Yasin",
  "Arezou Atefeh Azadeh Bahar Elham Elnaz Farzaneh Fatemeh Golnaz Hanieh Kimia Leila Mahsa Marjan Maryam Mina Mitra Narges Nazanin Negar Niloufar Parisa Raheleh Samira Sara Setareh Shadi Shirin Somayeh Yasaman Zahra Zeinab",
  "Abbasi Ahmadi Akbari Alizadeh Amini Asadi Azizi Babaei Bagheri Bahrami Bayat Dehghan Ebadi Ebrahimi Eskandari Fallah Farahani Fathi Ghaffari Ghanbari Ghasemi Ghorbani Habibi Haghighi Hajizadeh Hashemi Heidari Hosseini Jafari Jalali Jamshidi Javadi Kamali Karimi Kazemi Khani Khosravi Kiani Lotfi Mahmoudi Maleki Mansouri Mirzaei Moghaddam Mohammadi Mohseni Moradi Mousavi Najafi Naseri Nazari Norouzi Parsa Rad Rafiei Rahimi Rahmani Rajabi Rasouli Rezaei Rostami Saberi Sadeghi Salehi Samadi Shahbazi Sharifi Shirazi Soltani Taheri Tavakoli Vahidi Yazdani Yousefi Zamani Zand Zarei"
);
const AFGHAN: Pool = P(
  "Abdul Ahmad Baryalai Ehsan Farid Fawad Habib Hamid Haroon Idris Jamshid Javid Karim Khalid Massoud Mirwais Najib Nasir Omid Qais Rahmat Rohullah Samim Shafiq Sharif Sohrab Tariq Wahid Walid Yama Zabi Zaki Zalmai",
  "Fatima Freshta Laila Mariam Nargis Parwin Roya Shabnam Soraya Zahra Zohra",
  "Ahmadi Ahmadzai Akbari Amiri Azizi Barakzai Faizi Haidari Hakimi Hamidi Hashimi Hotak Ibrahimi Jalalzai Kakar Karimi Karimzada Mohammadi Mohammadzai Nabizada Naseri Nazari Niazi Noori Noorzai Popal Qaderi Rahimi Rahmani Rasooli Rezai Safi Sahak Sarwari Sediqi Shinwari Sultani Wardak Yousufzai Zadran Zazai"
);
const TURKISH: Pool = P(
  "Ahmet Alper Arda Atakan Baran Barış Batuhan Berkay Burak Caner Cem Cihan Deniz Doruk Efe Ege Emir Emre Enes Eren Erhan Ertuğrul Fatih Ferhat Furkan Gökhan Hakan Halil Hasan Hüseyin İbrahim İlker İsmail Kaan Kadir Kemal Kerem Koray Levent Mahmut Mehmet Mert Metin Muhammed Murat Mustafa Oğuz Oğuzhan Okan Onur Orhan Osman Ömer Ozan Polat Rıdvan Sedat Selim Semih Serdar Serhat Serkan Sinan Süleyman Tolga Tuncay Tunahan Umut Uğur Ümit Volkan Yasin Yavuz Yiğit Yunus Yusuf",
  "Aslı Ayşe Aylin Ayşegül Begüm Beyza Burcu Büşra Ceren Damla Derya Didem Dilara Ebru Ece Eda Elif Emine Esra Fatma Gamze Gizem Gül Hande Hatice İpek İrem Kübra Melek Meltem Merve Nazlı Nur Özge Özlem Pınar Rabia Seda Selin Sevgi Sıla Şeyma Tuğba Yağmur Yasemin Zehra Zeynep",
  "Acar Akbaş Akın Aksoy Aktaş Aslan Ateş Avcı Aydın Ayhan Bal Balcı Başaran Bayram Bilgin Bozkurt Bulut Candan Çakır Çelik Çetin Çiftçi Coşkun Dağ Demir Demirci Doğan Duman Durmaz Ekinci Erdem Erdoğdu Eren Ergin Erol Ersoy Gök Gül Güler Güneş Gürsoy Işık Kaplan Kara Karaca Karakaya Karataş Kaya Keskin Kılıç Koç Korkmaz Köse Kurt Kuş Metin Öz Özcan Özdemir Özer Özkan Özmen Öztürk Peker Polat Sağlam Şahin Sarı Şen Şimşek Soylu Taş Tekin Topal Toprak Tuncer Turan Turgut Türkmen Uçar Uysal Ünal Uzun Yalçın Yaman Yavuz Yıldırım Yıldız Yılmaz Yüksel Zengin"
);
const MAGHREB: Pool = P(
  "Abdelhak Abdelkader Achraf Adel Adil Amine Anas Aymen Ayoub Aziz Badr Bilal Brahim Driss Elias Fouad Hakim Hamza Hicham Idriss Ilyas Imad Ismael Jamal Karim Khalid Lotfi Mehdi Mohamed Mounir Mourad Moussa Nabil Nassim Nordine Omar Othmane Rachid Reda Redouane Riad Saad Said Salah Samir Sofiane Taoufik Tarik Walid Yanis Yassine Younes Youssef Zakaria",
  "Amina Asma Fatima Hajar Houda Ikram Imane Karima Khadija Laila Lamia Leila Meryem Nadia Naima Najat Nawal Nora Salima Samira Sanaa Sara Siham Soukaina Yasmine Zineb",
  "Abidi Achour Alaoui Amrani Aouad Ayari Azizi Bahri Bakkali Belhaj Belkacem Ben_Amor Ben_Salah Benaissa Benali Benamar Benchekroun Benjelloun Benmoussa Bennani Berrada Boudiaf Boukhari Bouras Bouzid Brahimi Chakir Chaoui Charfi Cherif Dahmani Djebbar El_Amrani El_Fassi El_Khattabi El_Mansouri El_Ouali Essaidi Ferhat Filali Gharbi Haddadi Hadji Hamdi Hamidi Haouari Idrissi Jaziri Jebali Kabbaj Kaddour Khaldi Khelifi Laaroussi Lahlou Lamrani Larbi Mahjoub Mansouri Mebarki Messaoudi Mokhtari Nasri Omari Ouazzani Rahmani Rezgui Saadi Saidi Sebti Slimani Tahiri Tazi Touati Toumi Trabelsi Yahiaoui Zerouali Ziani Zouari"
);
const LEVANTINE: Pool = P(
  "Abdallah Adham Adnan Ahmad Alaa Ali Amer Anas Ayman Bashar Basel Bassam Bilal Elias Fadi Fares Fouad George Ghassan Habib Hadi Haitham Hamza Hassan Hisham Hussein Ibrahim Ihab Imad Iyad Jad Jihad Joseph Karim Khaled Khalil Laith Maher Mahmoud Majd Malek Marwan Mazen Mohammad Mohanad Moussa Mustafa Nabil Nader Nasser Nizar Omar Qusai Rabih Raed Rafic Rami Rayan Saif Samer Sami Tarek Wael Walid Wissam Yahya Yazan Youssef Zaid Ziad",
  "Alaa Aline Amal Aya Carla Dalia Dana Diala Farah Hala Hanan Hiba Jana Joumana Lama Lamis Lara Layal Layla Lina Lubna Maya Mira Mona Nadine Nour Rana Rania Rasha Reem Rima Rita Sally Samar Sara Tala Yara Zeina",
  "Abboud Abdallah Abou_Khalil Abu_Zaid Aoun Asfour Ashkar Atallah Awad Ayoub Azar Bakri Barakat Basha Bazzi Bishara Chahine Daher Dakdouk Daoud Darwish Deeb Eid Fakhoury Farah Fayad Ghanem Ghosn Habib Haddad Hajjar Halabi Hamad Hamdan Hammoud Hariri Hawi Hijazi Homsi Issa Jaber Jabbour Kanaan Karam Karaki Kassab Kassem Kattan Khalil Khatib Khoury Maalouf Makki Malouf Mansour Masri Mikhael Moussa Mrad Mroueh Najjar Nassar Nasser Obeid Odeh Qasim Rahal Rizk Saab Saad Sabbagh Salameh Salem Saleh Salloum Sarkis Sayegh Shaheen Shami Shehadeh Sleiman Tannous Tawil Yassin Younes Zaher Zein Zreik"
);
const EGYPTIAN: Pool = P(
  "Abdelrahman Adham Ahmed Alaa Ali Amir Amr Ashraf Ayman Bassem Belal Ehab Emad Eslam Essam Fady Fares Gamal Hany Hassan Hatem Hazem Hesham Hossam Ibrahim Islam Karim Khaled Maged Mahmoud Mazen Medhat Mena Moataz Mohab Mohamed Moemen Mostafa Nader Omar Ramy Sameh Sayed Seif Shady Sherif Tamer Tarek Wael Waleed Yasser Yehia Youssef Zeyad",
  "Alaa Amira Aya Basma Dina Doaa Eman Esraa Farida Fatma Habiba Hager Heba Jana Malak Mariam Marwa May Menna Mona Nada Nadine Nancy Noha Nour Omnia Radwa Rana Rawan Reem Salma Sara Shahd Shaimaa Yara Yasmin",
  "Abdelaziz Abdelghany Abdelhamid Abdelkader Abdelrahman Abdelsalam Abouzeid Ali Amin Amer Ashour Ashry Attia Awad Badawy Badr Bakr Barakat Bassiouny Darwish Eid El-Beltagy El-Gendy El-Masry El-Said El-Sayed El-Sherbiny Emam Ezzat Fahmy Farag Farouk Fathy Fawzy Gaber Gad Galal Gomaa Habib Hafez Hamdy Hamed Hassan Hassanein Helmy Hosny Hussein Ibrahim Ismail Kamal Kamel Khalifa Khalil Khattab Lotfy Magdy Mahmoud Mansour Maher Metwally Morsy Mostafa Mounir Mourad Nabil Naguib Nasr Nassar Nour Okasha Osman Radwan Ragab Ramadan Rashad Rizk Saad Sabry Saleh Salem Samir Selim Shaaban Shafik Shalaby Shawky Sobhy Soliman Taha Tawfik Wahba Yassin Youssef Zaki Zidan"
);
const IRAQI: Pool = P(
  "Abbas Ahmed Ali Ammar Anmar Aram Bashar Diyar Faisal Haider Hassan Hawar Hiwa Hussein Karrar Khalid Laith Mahdi Marwan Mohammed Muntadher Murtadha Mustafa Omar Qasim Rebin Rebwar Saad Saif Sajjad Salam Sarmad Yasser Younis Zaid Zanyar",
  "Aya Baraa Dunya Hajar Hawra Maryam Noor Rusul Sara Shahad Shilan Tabarak Zahra Zainab",
  "Abbas Abdulhussein Abdulkareem Abdullah Al-Bayati Al-Dulaimi Al-Hasani Al-Janabi Al-Jubouri Al-Khafaji Al-Maliki Al-Obaidi Al-Rubaie Al-Saadi Al-Samarrai Al-Shammari Al-Tai Al-Zubaidi Aziz Fadhil Hameed Hamid Hussein Jabbar Jassim Kadhim Karim Khalaf Khudair Mahdi Majeed Muhsin Naji Rashid Sabah Sabri Saleh Salman Shukur Taha Yousif Zaidan"
);
const GULF: Pool = P(
  "Abdulaziz Abdullah Abdulrahman Ahmed Ali Bader Bandar Eissa Fahad Faisal Faris Ghanim Hamad Hamdan Hamza Hassan Humaid Ibrahim Jassim Khalid Khalifa Majid Mansour Mishaal Mohammed Mubarak Nasser Nawaf Obaid Omar Rashid Saad Saeed Saleh Salem Salman Saqr Saud Sultan Talal Turki Waleed Yousef Zayed",
  "Aisha Alanoud Amal Dalal Fatima Haya Hessa Latifa Maha Maryam Moza Noura Reem Sara Shaikha Shamma",
  "Al-Ali Al-Amiri Al-Anazi Al-Balushi Al-Dosari Al-Falasi Al-Ghamdi Al-Hajri Al-Hammadi Al-Harbi Al-Hashimi Al-Hosani Al-Jaber Al-Juhani Al-Kaabi Al-Ketbi Al-Khamis Al-Mansouri Al-Marri Al-Mazrouei Al-Muhairi Al-Mutairi Al-Nahdi Al-Naimi Al-Neyadi Al-Otaibi Al-Qahtani Al-Qasimi Al-Rashidi Al-Romaithi Al-Saadi Al-Shammari Al-Shamsi Al-Shehri Al-Subaie Al-Suwaidi Al-Tamimi Al-Zaabi Al-Zahrani Buhumaid"
);
const HEBREW: Pool = P(
  "Adir Alon Amir Amit Ariel Asaf Avi Aviv Barak Ben Daniel Dor Dvir Eitan Elad Eliran Eyal Gal Gil Guy Idan Ido Ilan Itai Itamar Liad Lior Matan Moshe Nadav Natan Nir Noam Ofir Omer Omri Oren Or Ran Rom Ron Roy Sagi Shai Shahar Tal Tomer Uri Yair Yaniv Yarden Yonatan Yosef Yuval Ziv",
  "Adi Avigail Dana Eden Efrat Gali Hadar Hila Inbar Keren Lihi Liron Maya Michal Moran Noa Noy Ofir Roni Rotem Shani Shir Shira Sivan Tal Tamar Yael Yarden",
  "Aharoni Alkobi Amar Amsalem Ashkenazi Atias Avraham Azoulay Barak Bar-On Ben-Ami Ben-David Ben-Haim Biton Buzaglo Cohen Dahan Dayan Edri Elbaz Eliyahu Fine Friedman Gabay Goldberg Golan Greenberg Hadad Hazan Katz Klein Levi Levy Lugasi Malka Mizrahi Mor Nahum Ohana Ohayon Peretz Pinto Rosen Rosenberg Sabag Segal Shalom Shapiro Sharabi Tal Vaknin Yosef Zohar"
);
const INDIAN_NORTH: Pool = P(
  "Abhishek Aditya Ajay Akash Akshay Aman Amit Anil Ankit Arjun Ashish Bharat Deepak Dev Dhruv Gaurav Gurpreet Harman Harpreet Harsh Himanshu Jaspreet Jatin Kapil Karan Kuldeep Lovepreet Manish Manpreet Mohit Mukesh Naveen Nikhil Nishant Parveen Pawan Pradeep Prince Raghav Rahul Rajat Rajesh Rakesh Ranjit Ravi Rishabh Rohan Rohit Sachin Sagar Sahil Sandeep Sanjay Shivam Shubham Siddharth Sukhdeep Sumit Sunil Suraj Tushar Varun Vikas Vikram Vinay Vishal Vivek Yash Yogesh",
  "Aarti Aditi Ananya Anjali Asha Bhavna Deepika Divya Geeta Isha Jyoti Kajal Kavita Komal Mansi Meena Monika Muskan Neha Nikita Nisha Pooja Preeti Priya Rani Renu Ritika Riya Sakshi Sangeeta Sapna Seema Shivani Simran Sneha Sonam Sonia Sunita Swati Tanvi Vandana",
  "Aggarwal Arora Bajwa Bansal Bhardwaj Bhatia Bisht Brar Chaudhary Chauhan Chopra Dahiya Deol Deswal Dhaliwal Dhillon Dubey Gahlot Gill Goel Grewal Gulia Gupta Hooda Jain Jangra Joshi Kadian Kapoor Kaushik Khanna Khatri Kohli Kumar Maan Malhotra Malik Mehra Mehta Mishra Nagar Negi Pandey Panwar Patel Rana Randhawa Rathee Rathore Rawat Saini Sandhu Saxena Sehrawat Sharma Shukla Sidhu Singh Solanki Tanwar Thakur Tiwari Tomar Tyagi Verma Virk Yadav"
);
const TAMIL: Pool = P(
  "Anand Arun Ashwin Dinesh Ganesh Gopi Haresh Hari Karthik Kavin Kumar Mahesh Mohan Mugilan Naveen Prakash Prem Rajiv Ramesh Ravin Saravanan Sathish Selvam Shankar Siva Suresh Thanesh Vijay Vikneswaran Vinoth Yuvaraj",
  "Anitha Darshini Devi Kavitha Malathi Nithya Priya Saranya Sangeetha Shalini Sharmila Thivya Vasanthi Yogeswari",
  "Arumugam Balakrishnan Chandran Devan Gopal Govindasamy Jayaraman Kannan Krishnan Letchumanan Maniam Manickam Maran Munusamy Murugan Muthu Muthusamy Nadarajah Nadesan Nair Palaniappan Perumal Pillai Rajan Rajendran Ramakrishnan Raman Ramasamy Sekaran Selvaraj Sivanesan Subramaniam Suppiah Thangaraj Veerappan Velu"
);
const INDIAN_SOUTH: Pool = P(
  "Anirudh Arun Ashwin Ganesh Harish Karthik Kiran Mahesh Manoj Naveen Pranav Prakash Rakshith Santhosh Sathya Srinivas Suresh Vignesh Vijay Vinay",
  "Anusha Deepa Divya Kavya Keerthana Lakshmi Meenakshi Nandini Shruthi Sindhu Swathi",
  "Babu Bhat Chandran Gowda Hegde Iyer Kamath Krishnan Kurup Menon Murthy Naidu Naik Nair Nambiar Pillai Poojary Prasad Raju Raman Rao Reddy Shetty Subramanian Varma"
);
const INDIAN_NORTHEAST: Pool = P(
  "Bikash Biren Chaoba David Ibomcha James John Lalrinsanga Malsawma Meiraba Moses Nganba Pritam Rahul Rohit Ronaldo Samuel Sanathoi Somorjit Thangboi Thoiba Tomba",
  "Bembem Chaoba Esther Jamuna Lalremruati Linthoi Mary Nungshi Sanathoi Sarjubala Thoibi",
  "Angami Ao Basumatary Bhutia Borah Boro Chawngthu Das Gogoi Gurung Haokip Hazarika Hmar Jamir Kalita Kipgen Konyak Laishram Lepcha Limbu Longkumer Meitei Moirangthem Naorem Ningthoujam Pachuau Pertin Rai Ralte Sailo Saikia Sema Shimray Tamang Tayeng Thapa Thokchom Vaiphei Yumnam Zimik"
);
const PAKISTANI: Pool = P(
  "Aamir Abbas Abdullah Adnan Ahmed Ali Anees Asad Asim Atif Awais Babar Bilal Danish Fahad Faisal Farhan Fawad Haider Hamza Haris Hassan Ibrahim Imran Irfan Ismail Junaid Kamran Kashif Khurram Mehmood Mubashir Mudassar Nadeem Nasir Naveed Nouman Omar Qasim Rashid Rizwan Saad Sajid Salman Sarfraz Shahbaz Shahid Shahzaib Shayan Shehzad Shoaib Sohail Tahir Talha Tariq Umair Umar Usman Waqar Waqas Waseem Yasir Zain Zeeshan Zubair",
  "Aisha Amina Anum Areeba Ayesha Bushra Fatima Hina Hira Iqra Kiran Komal Laiba Maham Maria Maryam Mehwish Nadia Nida Noor Rabia Saba Sadia Sana Sidra Zainab Zara",
  "Abbasi Afridi Ahmed Akhtar Akram Ali Ansari Anwar Arshad Ashraf Aslam Awan Baig Baloch Bangash Bhatti Bukhari Chaudhry Cheema Dar Durrani Farooqi Gondal Haider Hashmi Hussain Iqbal Javed Jutt Kakar Khan Khattak Khokhar Mahmood Malik Marwat Mehmood Memon Mengal Minhas Mirza Mughal Naqvi Nawaz Niazi Orakzai Qureshi Rajput Rana Raza Rehman Saeed Satti Shah Shaikh Shinwari Siddiqui Soomro Tareen Virk Warraich Wazir Yousafzai Zafar Zaman"
);

// ---------- East Asia ----------

const JAPANESE: Pool = P(
  "Akira Asahi Atsushi Daichi Daiki Daisuke Eiji Fumiya Genki Haruto Hayate Hayato Hideo Hiroki Hiroshi Hiroto Hiroyuki Issei Jun Junya Kai Kaito Katsuya Kazuki Kazuma Kazuya Keisuke Keita Kenji Kenta Kento Kohei Koji Koki Kosei Kosuke Makoto Manabu Masahiro Masaki Masato Masaya Mitsuki Naoki Naoya Nobuyuki Rei Ren Riku Rikuto Ryo Ryoma Ryosuke Ryota Ryuichi Ryuto Satoshi Seiya Shigeru Shingo Shinji Shinya Sho Shogo Shohei Shota Shun Shunsuke Soma Sota Taichi Taiga Taishi Takahiro Takashi Takeshi Takuma Takumi Takuya Tatsuki Tatsuya Tetsuya Tomoki Tomoya Toru Tsubasa Wataru Yamato Yosuke Yudai Yuji Yuki Yuma Yusei Yusuke Yuta Yutaka Yuto",
  "Akari Ami Aoi Asuka Ayaka Ayumi Chihiro Emi Erika Haruka Hikaru Hina Hitomi Honoka Kaede Kana Kanako Kaori Kokoro Kotone Mai Maki Mana Manami Mao Mayu Megumi Mei Miho Mika Mio Misaki Miu Miyu Moe Momoka Nanami Nao Natsuki Natsumi Nozomi Rika Riko Rin Rina Risa Saki Sakura Saori Sayaka Shiho Shiori Suzu Tomomi Yui Yuka Yukari Yuna",
  "Abe Ando Aoki Arai Endo Fujii Fujimoto Fujita Fujiwara Fukuda Goto Hara Harada Hasegawa Hashimoto Hayashi Hirano Honda Igarashi Iida Ikeda Imai Inoue Ishida Ishii Ishikawa Ito Iwasaki Iwata Kaneko Kato Kawamura Kikuchi Kimura Kinoshita Kitamura Kobayashi Kojima Komatsu Kondo Kubo Kudo Kuroda Maeda Maruyama Masuda Matsuda Matsui Matsumoto Matsuo Miura Miyamoto Miyazaki Mizuno Mori Morita Murakami Murata Nagai Nagata Nakagawa Nakajima Nakamura Nakano Nakayama Narita Nishida Nishimura Noda Noguchi Nomura Oda Ogawa Ohashi Ohno Okada Okamoto Okazaki Onishi Ono Osawa Ota Otani Otsuka Oyama Saito Sakai Sakamoto Sakurai Sano Sasaki Sato Sawada Shibata Shimada Shimizu Sugawara Sugimoto Sugiyama Suzuki Takada Takagi Takahashi Takano Takeda Takeuchi Tamura Tanabe Tanaka Taniguchi Tsuchiya Uchida Ueda Ueno Wada Watanabe Yamada Yamaguchi Yamamoto Yamashita Yamazaki Yano Yokota Yokoyama Yoshida Yoshikawa Yoshimura"
);
const KOREAN: Pool = P(
  "Beom-seok Byung-hoon Chang-min Dae-hyun Dong-hyun Dong-min Dong-wook Eun-woo Gun-woo Gyu-min Ha-jun Hae-sung Ho-jin Hyun-jin Hyun-soo Hyun-sung Hyun-woo In-ho In-sung Jae-ho Jae-hyun Jae-min Jae-sung Jae-won Ji-ho Ji-hoon Ji-hwan Ji-sung Ji-won Jin-ho Jin-woo Jong-min Joo-sang Joon-ho Joon-young Jun-ho Jun-seo Jun-young Kang-min Ki-hoon Ki-tae Kwang-soo Kyung-ho Min-ho Min-jae Min-jun Min-kyu Min-seok Min-soo Min-woo Sang-hoon Sang-min Sang-woo Se-jin Seo-jun Seok-jin Seong-ho Seung-hyun Seung-min Si-woo Soo-hyun Sung-hoon Sung-jin Sung-min Tae-hyun Tae-min Tae-woo Woo-jin Woo-sung Ye-jun Yong-ho Yong-jun Yoon-ho Young-ho Young-jae Young-min",
  "Bo-ra Chae-won Da-hye Eun-bi Eun-ji Ga-eun Ha-eun Ha-na Ha-yoon Hye-jin Hye-won Hyo-jin Hyun-ji Ji-eun Ji-hye Ji-min Ji-woo Ji-yeon Jung-ah Mi-rae Min-ji Min-seo Na-yeon Na-young Se-young Seo-yeon So-hee So-yeon Soo-ah Soo-jin Su-bin Su-min Ye-jin Ye-rin Yoo-jin Yoon-ah Yu-jin Yu-na",
  "Kim Kim Kim Kim Lee Lee Lee Park Park Choi Choi Jung Jung Ahn Bae Baek Bang Byun Cha Chang Cho Chu Do Eom Gil Gong Gu Ha Han Heo Hong Hwang Hyun Jang Jeon Ji Jin Jo Joo Kang Ki Ko Kong Koo Kwak Kwon Lim Maeng Min Moon Na Nam Noh Oh Pyo Ryu Seo Seok Seol Shim Shin Son Song Suh Sung Tak Wang Won Woo Yang Yeo Yeom Yoo Yoon"
);
const CHINESE: Pool = P(
  "Bin Bo Chao Cheng Chenxi Chengyu Dawei Dong Fan Feng Gang Guang Guoqiang Haitao Haiyang Hao Haojie Haoran Hongwei Hui Jiahao Jialong Jianguo Jianhua Jianjun Jiawei Jie Jinlong Jun Junfeng Junjie Kai Kaiwen Kang Lei Liang Lin Long Meng Ming Minghao Mingze Ning Peng Pengfei Qi Qiang Rui Shaohua Shuai Tao Tengfei Tian Tianyu Wei Weidong Weijie Wenbin Wenhao Wenjie Xiang Xiaobo Xiaofeng Xiaolong Xiaoming Xin Xinyu Xudong Yang Yi Yibo Yifan Yong Yongjun Yongqiang Yu Yuhang Yunfei Yuxuan Zhen Zhigang Zhihao Zhiqiang Zhiwei Zihao Zijian Zixuan",
  "Dan Fang Fei Hong Hua Huan Huimin Jia Jiaqi Jiaxin Jiayi Jing Juan Lan Li Lili Lina Ling Lu Man Mei Meiling Min Na Ning Ping Qian Qing Qiong Rong Rui Shan Shasha Shiyu Shu Siyu Tian Ting Wen Wenjing Xia Xiaoling Xiaoyan Xin Xinyi Xiu Xue Yan Yanan Yao Yi Ying Yu Yuan Yue Yujie Yun Yuting Zhen Ziyi",
  "An Bai Bao Bi Bian Cai Cao Chai Chang Chen Cheng Chu Cui Dai Deng Ding Dong Du Duan Fan Fang Feng Fu Gan Gao Ge Geng Gong Gu Guan Guo Han Hao He Hong Hou Hu Huang Huo Ji Jia Jiang Jiao Jin Jing Kang Ke Kong Lai Lan Lei Li Lian Liang Liao Lin Ling Liu Long Lu Luo Lyu Ma Mao Mei Meng Miao Mo Mu Ni Nie Niu Ouyang Pan Pang Pei Peng Pu Qi Qian Qiao Qin Qiu Qu Ren Ruan Shang Shao Shen Sheng Shi Shu Song Su Sun Tan Tang Tao Tian Tong Wan Wang Wei Wen Weng Wu Xi Xia Xiang Xiao Xie Xin Xing Xiong Xu Xue Yan Yang Yao Ye Yi Yin You Yu Yuan Yue Yun Zang Zeng Zha Zhai Zhan Zhang Zhao Zheng Zhong Zhou Zhu Zhuang Zou Zuo"
);
const TAIWANESE: Pool = P(
  "Cheng-Han Chia-Hao Chien-Hung Chih-Hao Chih-Wei Chin-Lung Chun-Chieh Chun-Hsien Guan-Yu Hao-Yu Hsin-Hung Hung-Wei Jia-Wei Jun-Hao Kai-Wen Ming-Che Po-Han Po-Yu Sheng-Wen Shih-Hao Tzu-Wei Wei-Lun Wei-Ting Wen-Hao Yen-Ting Yi-Chun Yu-Cheng Yu-Hsuan",
  "Chia-Ling Hsin-Yi Hui-Chun Mei-Ling Pei-Shan Shu-Fen Ting-Yu Tzu-Han Wan-Ju Ya-Ting Yi-Ching Yu-Ting",
  "Chan Chang Chao Chen Cheng Chiang Chien Chiu Chou Chu Chuang Chung Fan Fang Ho Hou Hsiao Hsieh Hsu Hsueh Hu Huang Hung Kang Kao Ko Kuo Lai Li Liang Liao Lin Liu Lo Lu Pan Peng Shen Shih Su Sun Sung Tai Tang Teng Ting Tsai Tseng Tu Wang Wei Wen Weng Wu Yang Yeh Yen Yu"
);
const CANTONESE: Pool = P(
  "Alvin Cheuk-Hin Chi-Ming Chi-Wai Chun-Kit Hin-Lung Ho-Yin Hoi-Fung Jason Ka-Chun Ka-Ho Ka-Wai Kai-Chung Kelvin Kin-Man Kwok-Wai Man-Kit Ping-Kwan Siu-Ming Tak-Wah Tsz-Hin Wai-Lun Wing-Hong Yat-Long Yiu-Ming",
  "Hoi-Ching Ka-Yan Lok-Yi Mei-Yee Suet-Ying Sze-Wan Tsz-Ying Wing-Sze Yuen-Ting",
  "Au Chan Cheng Cheung Chiu Choi Chow Chu Chung Fan Fung Ho Hui Hung Kong Kwan Kwok Lai Lam Lau Lee Leung Lo Lok Lui Luk Ma Mak Man Mok Mui Ng Ngai Pang Poon Shum Sin Siu So Szeto Tam Tang To Tong Tsang Tse Wan Wong Yeung Yim Yip Yiu Yu Yuen"
);
const MONGOLIAN: Pool = P(
  "Altangerel Amarsaikhan Anand Ankhbayar Ariunbold Baatar Bat-Erdene Batbayar Batjargal Batmunkh Battulga Bayarsaikhan Bilguun Bold Boldbaatar Byambaa Chinzorig Davaa Dorj Enkhbat Enkhbold Erdene Erkhembayar Galbadrakh Ganbaatar Ganbold Gantulga Ganzorig Khurelbaatar Lkhagva Munkh-Orgil Munkhbat Naranbaatar Nyambayar Ochir Odbayar Orgil Otgon Purev Sukhbaatar Sukhbat Tamir Telmen Temuujin Temuulen Tengis Tsogt Tuguldur Tulga Tumur Tuvshinbayar Uuganbayar Zolboo Zorig",
  "Altantsetseg Ariunaa Bayarmaa Bolormaa Enkhjargal Enkhtuya Gerel Khulan Munkhtsetseg Nandin Narantsetseg Nomin Odval Oyuun Oyunchimeg Sarangerel Sarnai Saruul Solongo Tsetsegmaa Tungalag Urantsetseg Uyanga",
  "Adiya Altankhuyag Amgalan Baasanjav Badamdorj Bat-Ochir Batbold Batsaikhan Batsukh Battulga Bayarmagnai Byambadorj Chuluunbat Damdin Dashdorj Dashnyam Davaadorj Demberel Dorjsuren Enkhbayar Enkhtaivan Erdenebat Erdenebileg Ganbaatar Gankhuyag Gansukh Ganzorig Gombosuren Gurragchaa Jambal Jargalsaikhan Lkhagvasuren Luvsan Mendbayar Mishig Munkhbat Myagmar Nergui Nyamdorj Nyamsuren Ochirbat Otgonbaatar Oyunbaatar Purevdorj Purevjav Renchin Sainbayar Sambuu Sharav Sodnom Sukhbat Tserendorj Tsend Tsogtbaatar Tumenbayar Tumurbaatar Ulziibat Yadamsuren Zorigt"
);

// ---------- Southeast Asia ----------

const FILIPINO: Pool = P(
  "Angelo Arnel Arvin Benjie Carlo Cesar Christian Danilo Dennis Dindo Edgar Eduardo Edward Edwin Elmer Emmanuel Erwin Ferdinand Francis Gabriel Gerald Gilbert Glenn Harold Ian Jayson Jeremy Jericho Jerome John Jomar Jonel Jose Joshua Juan Julius Kenneth Kevin Kim Lito Luis Manny Mario Mark Marlon Marvin Melvin Michael Nathaniel Noel Orlando Patrick Paul Raffy Ramil Ramon Randy Raymond Rene Reynaldo Richard Rico Rodel Rodrigo Rogelio Roland Rolando Romeo Ronald Ronnel Rowel Rudy Ruel Ryan Santiago Sherwin Tristan Virgilio Wilfredo",
  "Angel Angelica Bea Camille Carla Cherry Christine Clarissa Cristina Diana Erika Gina Grace Hazel Irish Jasmine Jennifer Jenny Jessa Jocelyn Joy Kathleen Katrina Kristine Liza Lorna Lovely Mae Maria Marian Maricel Marites Mary Michelle Nicole Princess Rica Rochelle Rosalie Rowena Sarah Sheila Trisha Vanessa",
  "Abad Abalos Aguilar Agustin Alcantara Alonzo Andrada Antonio Aquino Arellano Bacdayan Baguilat Balagtas Baltazar Bautista Belmonte Benitez Bernardo Buenaventura Cabrera Calderon Camacho Cariño Castillo Castro Catacutan Cayabyab Concepcion Cordero Corpuz Cortez Cruz David De_Guzman De_Jesus De_Leon De_Vera Del_Rosario Dela_Cruz Dimaculangan Dimayuga Dizon Domingo Dulnuan Enriquez Espino Espiritu Estrada Evangelista Fajardo Fernandez Ferrer Flores Francisco Garcia Gatdula Gonzales Guevarra Gutierrez Ignacio Javier Lacson Lazaro Legaspi Lopez Luna Macaraeg Madrigal Magbanua Magsaysay Malonzo Manalo Manansala Mariano Marquez Mendoza Mercado Miranda Molina Montemayor Morales Navarro Nicolas Ocampo Ortega Padilla Palma Panganiban Pangilinan Pascual Perez Pineda Ponce Quiambao Quinto Ramirez Ramos Reyes Rivera Robles Rosales Salazar Salonga Samonte San_Jose Santiago Santos Sarmiento Silvestre Sison Soriano Tolentino Tomas Torres Trinidad Tuazon Umali Valdez Valencia Velasco Vergara Villamor Villanueva Yambao Zamora Zapanta"
);
const THAI: Pool = P(
  "Adisak Amnat Anan Anucha Anuchit Apichat Arthit Banjong Boonchai Chaiwat Chakrit Chalerm Chanchai Channarong Chatchai Danai Decha Ekachai Jakkrit Jirayu Kampol Kiattisak Kittisak Komsan Kraisorn Krit Manop Mongkol Narong Nattapong Nattawut Niran Nirut Panupong Parinya Phairot Pichai Pichit Piyapong Pongsak Phongsak Prachya Pramote Prasert Prawit Preecha Sakchai Sakda Sarawut Sirichai Somboon Sombat Somchai Sompong Somsak Songkran Suchart Supachai Surachai Surasak Suriya Tanakorn Teerapong Thanawat Thawatchai Thaweesak Thongchai Udom Veera Virat Wanchai Warawut Watchara Weerachai Wichai Winai Witthaya Worapong Yuttana",
  "Achara Anong Apinya Busaba Chanida Chutima Duangjai Jiraphat Kanokwan Kanya Lalita Malee Nanthida Naree Nattaya Nicha Nittaya Orathai Pailin Panida Pimchanok Ploy Pranee Ratana Rungnapa Sasithorn Siriluck Siriwan Sudarat Sunisa Supatra Suwanna Thida Wanida Warunee Wilai Yupa",
  "Boonmee Boonsri Bunnak Chaisiri Chaiyaphum Chaiyasit Chanthara Charoensuk Chitchai Chumpol Homchan Jaidee Jantarat Kaewkla Kaewmanee Kamolrat Khamphan Khunthong Kiatprasert Kittikul Klinhom Kongkaew Maneerat Meesuk Nakprasit Nilsakul Onsri Panyasiri Phanthong Phetcharat Phongphan Phromsri Phuengsri Pongsiri Por_Chaiwat Por_Srisuk Prommin Punyawan Rattanakul Ruangrit Saelim Saengthong Saetang Saisuwan Sangthong Seesuk Siriwat Sirisuk Sitboonchai Sitkhunthong Somwang Songsri Sor_Jaidee Sor_Somboon Sor_Thongdee Srichai Srisawat Srisuk Sritong Sukjai Sukkasem Sukprasert Suwannarat Tansakul Thepsiri Thongdee Thongkam Thongsuk Wattana Wongchai Wongsa Wongsawat Yimyam Yodkaew Yooyen"
);
const VIETNAMESE: Pool = P(
  "An Anh Bao Binh Chien Cong Cuong Danh Dat Dinh_Trong Duc Duc_Anh Dang_Khoa Duy Gia_Huy Giang Hai Hao Hieu Hoang_Long Hung Huy Khang Khanh Khoa Kien Kiet Lam Loc Long Luan Manh Minh Minh_Quan Nam Nghia Nhan Nhat Phong Phu Phuoc Quan Quang Quoc Quoc_Bao Quy Sang Son Tai Tam Tan Thang Thanh Thanh_Tung Thien Thinh Thuan Tien Tien_Dat Tin Toan Tri Trung Tuan Van_Toan Viet Vinh Xuan_Truong",
  "Anh Bao_Tran Chau Chi Diem Giang Ha Hang Hanh Hien Hoa Hong Huong Khanh Kieu Kim Lan Lien Linh Loan Mai My Nga Ngoc Nhi Nhung Oanh Phuong Quyen Quynh Thanh Thao Thu Thuy Tien Trang Tram Tuyet Uyen Van Vy Xuan Yen",
  "Nguyen Nguyen Nguyen Nguyen Tran Tran Le Le Pham Pham Bui Cao Chau Chu Dam Dang Dao Diep Dinh Do Doan Duong Ha Ho Hoang Huynh Kieu La Lam Luong Luu Ly Mac Mai Nghiem Ngo Ninh Phan Quach Ta Tang Thach Thai To Ton Trieu Trinh Truong Vo Vu Vuong"
);
const BURMESE: Pool = P(
  "Aung Aye Bawi Bo Cung Hla Htet Htun Kaung Khin Khun Ko Kyaw Kyi Lian Lwin Maung Min Moe Myat Myo Naing Nay Ngun Nyan Nyein Phone Phyo Pyae Sai San Saw Sithu Soe Thant Thang Thura Tin Tun Van Wai Win Wunna Yan Ye Zaw Zayar Zin",
  "Aye Ei Hla Hnin Khin May Mya Myat Nandar Nilar Nwe Phyu Sandar Shwe Su Thandar Thazin Theingi Thida Thiri Yadanar Yin Zar",
  "Aung Aye Hein Hlaing Hmung Htay Htet Htoo Htun Khai Khaing Khine Kyaw Latt Lian Linn Lwin Mang Maung Min Moe Mon Myat Myint Myo Naing Nyunt Oo Paing Phyo San Sang Shein Shwe Soe Swe Thang Thant Thaw Thawng Thein Thu Thura Tin Tun Van Wai Win Wunna Yan Zaw Zin"
);
const JAVANESE: Pool = P(
  "Adi Aditya Agung Agus Ahmad Aji Akbar Alfian Andika Andri Angga Anton Ardi Ari Arief Aris Arya Bagas Bagus Bambang Bayu Bima Budi Cahyo Catur Danang Dani Deni Dimas Doni Dwi Edi Eko Fajar Fandi Febri Ferdi Galang Galih Gilang Guntur Hadi Hari Hendra Hendro Heru Ilham Imam Indra Irfan Irwan Iwan Joko Kukuh Lukman Muhammad Nanang Nanda Pandu Panji Puji Raka Rama Rangga Reza Ridwan Rio Rizal Rizky Rudi Satria Setyo Sigit Slamet Surya Taufik Teguh Tri Wahyu Wawan Widi Wisnu Yanto Yoga Yogi Yudha Yudi Yusuf",
  "Anisa Anita Ayu Citra Dewi Diah Dian Dina Eka Endah Erna Fitri Fitriani Ika Indah Intan Kartika Laras Lestari Lia Lina Maya Mega Melati Nadia Nia Nina Novi Nur Nurul Puspita Putri Rahayu Ratih Ratna Retno Rina Rini Sari Sekar Sinta Siti Sri Tari Tika Utami Wahyuni Widya Wulan Yanti Yulia Yuni",
  "Adiputra Anggara Ardiansyah Arifin Aryanto Baskoro Budiman Cahyono Darmawan Dharma Effendi Fadillah Fauzi Febrianto Firmansyah Gunawan Hakim Handoko Harsono Hartono Haryanto Hendrawan Hermawan Hidayat Irawan Iskandar Jatmiko Kuncoro Kurniawan Kusnadi Kusuma Laksono Lesmana Mahardika Mahendra Maulana Mulyadi Mulyono Munandar Nugraha Nugroho Nurcahyo Nurdiansyah Nurhidayat Oktavian Pamungkas Perdana Permana Prabowo Prakoso Prasetyo Pratama Prayoga Priyanto Purnama Purnomo Purwanto Rahardjo Raharja Rahman Rahmat Ramadhan Riyadi Rosadi Rusdianto Sanjaya Santosa Santoso Saputra Saputro Sasongko Setiawan Setyawan Siswanto Subagyo Subroto Sudarmono Sudirman Sugiarto Suhendra Sujatmiko Sulistyo Sumantri Sumarno Suparman Supriyadi Supriyanto Suryadi Suryanto Susanto Suseno Sutanto Sutrisno Suwarno Suwito Syahputra Triyanto Utama Utomo Wahyudi Wardana Wibisono Wibowo Wicaksono Widianto Widodo Wijaya Winarno Winata Wirawan Yudistira Yulianto Zulkarnain"
);
const SUNDANESE: Pool = P(
  "Acep Ade Aep Agil Asep Cecep Dadan Dadang Dede Deden Dikdik Encep Endang Fahmi Fikri Galuh Gilang Iwan Jajang Maman Rahmat Rendi Riki Rizki Rohmat Tatang Tedi Ujang Wildan Yana Yayan Yudi",
  "Ai Dede Elis Euis Imas Lilis Neneng Nining Nuri Rani Resti Teti Yani Yayah",
  "Abdillah Firdaus Ginanjar Gumilar Hendarsyah Herdiana Hermansyah Heryanto Hidayat Iskandar Jamaludin Juanda Kartiwa Komara Kosasih Koswara Kurnia Mulyana Nugraha Nurjaman Permana Purnama Ramdani Rohman Rukmana Rustandi Saepudin Setia Solihin Somantri Sopandi Sudrajat Suganda Suherman Suhendar Sukmana Sunandar Suparman Supriatna Suryana Sutisna Taryana Wahyudin Wiguna Wijaya"
);
const BATAK: Pool = P(
  "Andre Binsar Bonar Daniel David Edison Ferdinand Frans Hendrik Hotman Jefri Johannes Jonathan Lamhot Leo Mangara Marthin Maruli Monang Parlin Poltak Riko Ruben Rudi Sahat Samuel Saut Tigor Togar Tumpal",
  "Debora Elisabeth Ester Lamria Lasma Marlina Novita Rina Romauli Rotua Sondang Tiur Uli Yohana",
  "Batubara Damanik Daulay Ginting Gultom Harahap Hasibuan Hutabarat Hutagalung Hutapea Hutasoit Limbong Lubis Lumbantobing Lumbanraja Malau Manalu Manurung Marbun Marpaung Munthe Naibaho Nainggolan Napitupulu Nasution Pakpahan Pangaribuan Panggabean Panjaitan Pardede Pardosi Pasaribu Pohan Purba Rajagukguk Rambe Ritonga Sagala Samosir Saragih Sembiring Siagian Siahaan Sianipar Sianturi Sibarani Sihombing Sihotang Silaban Silalahi Simamora Simanjuntak Simanungkalit Simatupang Simbolon Sinaga Sinambela Sinulingga Sirait Siregar Sitanggang Sitepu Sitohang Sitompul Sitorus Situmorang Tambunan Tampubolon Tarigan Tobing"
);
const MINANG: Pool = P(
  "Afrizal Aidil Fadli Fauzan Habib Hendri Ikhsan Iqbal Nofri Rafi Rahmad Rahmat Rinaldi Syafiq Syahrul Teuku Yusri Zainal Zulfikar Zulham",
  "Aisyah Cut Mutia Nurlela Rahma Suci Yeni Zahra",
  "Abdullah Amran Anwar Azwar Bakri Burhanuddin Chaniago Daud Effendi Guci Hamid Hasan Ibrahim Ismail Jalil Jambak Koto Marzuki Munir Nazar Piliang Rasyid Rusli Sikumbang Syahrial Syahrir Syarif Tanjung Usman Yusuf Zaini Zulkifli"
);
const BALINESE: Pool = P(
  "Bagus Gede Gusti Kadek Ketut Komang Made Nengah Nyoman Putu Wayan",
  "Ayu Kadek Ketut Komang Luh Made Nyoman Putu Wayan",
  "Adnyana Ardika Arta Artawan Astawa Budiarta Darma Dharmawan Gunarta Kariasa Kerta Mahendra Mertayasa Muliarta Parwata Sanjaya Saputra Sedana Suardana Suarta Suartika Subawa Sudana Sudarma Sudiarta Sudiasa Sujana Sukarma Sukerta Suparta Suryawan Sutama Swastika Widana Widiana Wiguna Winata Wirata Wirawan Yasa Yudana"
);
const EAST_INDONESIAN: Pool = P(
  "Adrianus Alfons Billy Boas Denny Elias Ferry Franky Frengky Hendrik Jacob Jefferson Kornelis Marsel Marthen Melkias Nelson Oktovianus Petrus Rocky Ronaldo Roy Semuel Stenly Titus Yance Yohanes Yosep",
  "Agnes Grace Maria Merry Novita Olivia Selfina Yosina Yuliana",
  "Bana Boro Bria Hayon Imbiri Kabes Kaisiepo Kalalo Kambuaya Kana Karundeng Kaunang Keraf Kleden Kogoya Lado Lasut Latuconsina Lay Lekatompessy Lestaluhu Lumentut Mambrasar Mandagi Mandowen Manek Mangindaan Manuputty Matulessy Murib Nahak Nanlohy Ola Pangemanan Pattiasina Pellupessy Radja Riwu Rompas Rumbewas Rumbiak Rumondor Runtuwene Sahetapy Salampessy Seran Solossa Sumual Tabuni Tahitu Tallo Tendean Tokan Tuasela Tuhuteru Tukan Tumbelaka Wanggai Waworuntu Wenda Wila Wospakrik Wowor Yikwa"
);
const SINO_INDONESIAN: Pool = P(
  "Albert Andrew Budi Edwin Felix Hendra Jason Johan Kevin Nicholas Robert Steven Vincent William Wilson",
  "Cindy Felicia Jessica Michelle Stephanie Vania",
  "Angkasa Budihardjo Chandra Darmadi Gunawan Halim Handoyo Hartanto Kusumo Liman Limantara Lukito Muliawan Salim Setiadi Suryadinata Sutedja Tandiono Tanoto Tanujaya Tanuwijaya Tedja Tjahjono Widjaja Wijaya Winata Wiranata"
);
const MALAY: Pool = P(
  "Adib Afiq Ahmad Aiman Amir Amirul Aqil Arif Ashraf Asyraf Azim Aziz Azlan Azri Azrul Badrul Danial Fahmi Faisal Faiz Farhan Faris Fikri Firdaus Hafiz Haikal Hakim Hakimi Hamzah Haris Harith Hazim Hilmi Idham Ikhwan Iqbal Irfan Izzat Izzul Kamarul Khairi Khairul Luqman Megat Muhammad Nabil Naim Nazri Nik Nizam Ridzuan Rizal Safwan Saiful Shafiq Shahrul Shamsul Shukri Syafiq Syahmi Syamil Syukri Taufiq Umar Wan Yusri Zaidi Zaim Zakwan Zamri Zulhelmi Zulkifli",
  "Aina Aisyah Alya Amira Anis Athirah Azura Balqis Farah Fatin Hani Hidayah Huda Husna Izzah Khadijah Liyana Maisarah Nabila Nadia Najwa Nora Norliza Nur Nurul Puteri Qistina Sarah Shahira Siti Suraya Syafiqah Syazwani Wani Yasmin Zulaikha",
  "Abdullah Ahmad Ali Ariffin Awang Azman Bahari Baharuddin Bakar Basri Borhan Dahlan Daud Deraman Embong Fauzi Ghani Halim Hamid Hanafi Harun Hashim Hassan Husin Ibrahim Idris Isa Ismail Jaafar Jalil Jamaluddin Johari Jusoh Kadir Kamaruddin Karim Kassim Khalid Latiff Mahmud Majid Manaf Mansor Marzuki Mokhtar Muda Musa Mustafa Nasir Nawi Noor Nordin Omar Osman Othman Pauzi Puteh Radzuan Rahim Rahman Ramli Rashid Razak Ripin Rosli Roslan Saad Sabri Safian Saidin Salleh Samad Sani Shaari Shafie Shamsuddin Shuib Sidek Suhaimi Sulaiman Tahir Taib Tajuddin Talib Wahab Yaakob Yahya Yunus Yusof Zahari Zaini Zainal Zakaria"
);
const SINO_MALAY: Pool = P(
  "Adrian Alvin Boon_Kiat Chee_Keong Choon_Hann Chun_Hao Desmond Eng_Soon Hock_Lai Jason Jia_Hao Jia_Jun Jun_Wei Kah_Wai Kai_Wen Kelvin Kian_Hock Chee_Wai Kin_Wah Marcus Raymond Seng_Huat Tze_Yong Wai_Kit Wei_Jian Wei_Kang Wei_Ming Weng_Kit Yi_Hao Yong_Sheng Zhi_Yang Zi_Xuan",
  "Hui_Min Jia_Yi Li_Ying Mei_Ling Pei_Shan Pei_Yee Shu_Fen Siew_Ching Sook_Yin Wan_Ting Xin_Yi Yee_Ling",
  "Ang Chai Chan Cheah Cheng Chew Chin Chong Choo Chow Chua Foo Goh Heng Ho Kang Khoo Koh Kong Kuan Lai Lam Lau Lee Leong Liew Lim Loh Loo Low Mah Mok Neoh Ng Ong Ooi Pang Phang Phua Poh Quek Saw Seah Siew Sim Soh Soon Tan Tay Teh Teo Thong Tiong Toh Voon Wee Wong Woon Yap Yee Yeoh Yew Yong"
);
const BORNEAN: Pool = P(
  "Awang Brandon Bryan Clement Dennis Donny Gilbert Henry Jack Jefferson Jonathan Julian Melvin Michael Robert Ronnie Stanley Watson",
  "Diana Florence Irene Jacqueline Linda Marcella Rosalind Suzanne",
  "Bujang Bumburing Dompok Embas Entulu Gimbad Jugah Kiandee Kitingan Kurup Lasimbang Linggi Majimbun Manyin Masing Moggie Mojuntin Ningkan Numpang Ongkili Riot Tangau"
);

// ---------- Africa ----------

const IGBO: Pool = P(
  "Chidi Chidiebere Chijioke Chima Chinedu Chinonso Chukwudi Chukwuemeka Ebuka Ekene Emeka Ifeanyi Ikechukwu Ikenna Izuchukwu Kelechi Kenechukwu Nnamdi Nonso Obinna Obiora Okechukwu Onyekachi Somto Tochukwu Uchenna Ugochukwu Uzoma",
  "Adaeze Amaka Amarachi Chiamaka Chidinma Chinwe Chioma Ebere Ifeoma Ijeoma Ngozi Nkechi Nneka Obiageli Uchechi",
  "Agu Anyanwu Chukwu Chukwuma Duru Ekwueme Emenike Eze Ezeh Ibekwe Igwe Ike Ilo Madu Mbah Nnadi Nnaji Nwachukwu Nwankwo Nweke Nwokolo Nwosu Obi Obiora Ogbonna Okafor Okeke Okereke Okoli Okonkwo Okoro Okoye Onuoha Onyema Opara Orji Osuji Udeh Udoh Ugwu Umeh Uzoma"
);
const YORUBA: Pool = P(
  "Abiodun Adebayo Adekunle Ademola Adetokunbo Akin Ayo Ayodeji Ayodele Babatunde Bayo Bode Damilola Dayo Deji Dele Femi Gbenga Jide Kayode Kehinde Kola Kunle Lanre Lekan Muyiwa Niyi Olamide Olumide Oluwaseun Oluwatobi Rotimi Segun Seyi Sola Taiwo Temitope Tobi Tosin Tunde Wale Yemi",
  "Abiola Adenike Bisi Bukola Folake Foluke Funmilayo Kemi Lola Modupe Ronke Shade Simisola Titilayo Tolu Yetunde Yewande",
  "Abiola Adebayo Adebisi Adeleke Ademola Adeniyi Adeoye Adesina Adewale Adeyemi Afolabi Afolayan Agbaje Ajayi Akande Akinola Akinwande Alabi Alao Aluko Ayodele Babalola Bakare Balogun Bello Falade Fashola Folarin Idowu Ilesanmi Kolawole Lawal Ogunbanjo Ogunlana Ogunleye Ogunsola Ojo Oladele Oladipo Olajide Olaniyan Olatunji Olawale Olayinka Oni Onifade Owolabi Oyebanji Oyelaran Oyeniyi Sanusi Taiwo"
);
const HAUSA: Pool = P(
  "Abdullahi Abubakar Aliyu Aminu Bashir Garba Haruna Ibrahim Idris Isa Kabiru Musa Nasiru Nura Sadiq Sani Suleiman Umar Usman Yahaya Yakubu Yusuf",
  "Aisha Amina Fatima Hadiza Halima Hauwa Maryam Rakiya Zainab",
  "Abdullahi Abubakar Adamu Ahmad Aliyu Bala Bello Danjuma Gambo Garba Hassan Ibrahim Idris Isah Jibrin Lawal Mohammed Musa Sani Shehu Suleiman Tanko Umar Waziri Yakubu Yusuf"
);
const GHANAIAN: Pool = P(
  "Abdul Daniel Ebenezer Ekow Emmanuel Eric Fiifi Ibrahim Isaac Issah Joseph Kofi Kojo Kwabena Kwadwo Kwaku Kwame Kwasi Kweku Michael Nana Nii Patrick Prince Richmond Samuel Yaw",
  "Abena Adwoa Afia Akosua Akua Ama Comfort Efua Esi Gifty Grace Mavis Yaa",
  "Acheampong Addo Adjei Adomako Afriyie Agyei Agyeman Akoto Amoah Amponsah Anane Ankrah Ansah Antwi Appiah Arthur Asamoah Asante Asare Atta Awuah Baah Badu Bediako Boadu Boateng Bonsu Danso Darko Frimpong Gyamfi Gyan Kyei Lamptey Mensah Nkansah Nyarko Obeng Ocansey Oduro Ofori Okyere Opoku Osei Owusu Quartey Quaye Sarpong Sowah Tetteh Twum Wiredu Yeboah"
);
const CAMEROONIAN: Pool = P(
  "Alain André Arnaud Blaise Boris Brice Bruno Cédric Charles Christian Clovis Désiré Didier Éric Fabrice Franck Francis Gaël Georges Ghislain Guy Hervé Jean Joël Landry Loïc Marcel Martial Maxime Patrick Paul Pierre Rodrigue Romuald Serge Stéphane Thierry Ulrich Willy Yannick Yvan",
  "Aline Brigitte Carine Clarisse Édith Estelle Florence Gaëlle Huguette Josiane Laure Mireille Nadège Sandrine Solange Vanessa",
  "Abanda Abega Atangana Ayissi Bassong Biyong Djomo Ebanda Ebongue Edimo Essomba Etame Etoundi Fokou Foning Fotso Kamga Kemajou Kouam Kuete Mbarga Mbida Mekongo Mvondo Nana Ndam Ndjeng Ndong Ngassa Ngono Nguemo Njikam Njoya Nkeng Nkoulou Omgba Owona Samba Simo Tagne Talla Tamo Tchamba Tchatchoua Tchoupo Tsague Wandji Youmbi Zang Zoa"
);
const CONGOLESE: Pool = P(
  "Cédric Chancel Christian Didier Dieumerci Emmanuel Exaucé Fiston Gloire Guy Héritier Hervé Jean Joël Jonathan Junior Landry Michel Olivier Papy Patrick Plamedi Rodrigue Ruddy Serge Trésor Yannick Yves",
  "Chantal Christelle Deborah Esther Francine Gloria Grâce Jolie Merveille Naomie Ornella Rachel Ruth Sarah",
  "Banza Bokila Ilunga Kabamba Kabeya Kabongo Kabuya Kalala Kalombo Kalonji Kamba Kanku Kapinga Kasongo Katende Katumba Kayembe Kazadi Kiala Kitenge Kongolo Lukoki Lukusa Mabiala Makengo Makiese Malonga Mampuya Matondo Mavinga Mbala Mbemba Mbenza Mbombo Mbuyi Mpoyi Muamba Mukadi Mukendi Mulamba Mulumba Mutombo Mwamba Ngalula Ngandu Ngoma Ngoy Nkulu Nsimba Ntumba Nzuzi Tambwe Tshibanda Tshilombo Tshimanga Wamba"
);
const SENEGALESE: Pool = P(
  "Abdoulaye Alassane Aliou Amadou Assane Babacar Bamba Boubacar Cheikh Daouda Demba Djibril El_Hadji Fallou Habib Ibrahima Idrissa Ismaïla Issa Khadim Lamine Malick Mamadou Mbaye Modou Mor Moussa Moustapha Oumar Ousmane Ousseynou Pape Saliou Samba Seydou Souleymane Thierno Youssou",
  "Adama Aïssatou Aminata Astou Awa Binta Coumba Dieynaba Fatou Khady Maïmouna Marème Mariama Ndeye Ngoné Oumou Penda Rama Rokhaya Sokhna Yacine",
  "Ba Badiane Badji Beye Bodian Camara Cissé Cissokho Dia Diagne Diakhaté Diallo Diarra Diatta Diédhiou Dieng Diop Diouf Dramé Fall Faye Fofana Gassama Gning Goudiaby Gueye Kandji Kane Lo Ly Mbaye Mbengue Mbodj Mendy Ndao Ndiaye Ndour Niang Niasse Sagna Samb Sané Sarr Seck Sène Senghor Sonko Sow Sy Sylla Tall Thiam Thiaw Touré Wade Wane"
);
const IVORIAN: Pool = P(
  "Abou Adama Arsène Cheick Cyrille Didier Emmanuel Franck Ghislain Habib Hamed Hervé Ibrahim Issouf Jonathan Kader Koffi Konan Kouadio Kouassi Lacina Max Moussa Olivier Romaric Salif Serge Seydou Siaka Souleymane Stéphane Sylvain Wilfried Yannick Yao Yaya",
  "Adjoua Affoué Akissi Amenan Aya Estelle Fatoumata Mariam Murielle Nadège Rokia",
  "Aka Amani Assi Bakayoko Bamba Boka Coulibaly Dembélé Diabaté Diarrassouba Diomandé Dosso Doukouré Fofana Gnahoré Kaba Kanté Keïta Koffi Konan Konaté Koné Kouadio Kouakou Kouamé Kouassi Kouyaté Meïté N'Dri N'Guessan N'Zi Ouattara Sangaré Sanogo Sidibé Soro Soumahoro Sylla Tanoh Tiéné Touré Traoré Yao Yapi Yéo Zadi"
);
const NGUNI: Pool = P(
  "Andile Ayanda Bheki Bongani Dumisani Kagiso Katlego Khaya Lebohang Lindani Lungile Luyanda Lwazi Mandla Mpho Musa Nhlanhla Njabulo Nkosinathi Phumlani Sandile Sanele Sibusiso Siphiwe Sipho Siya Siyabonga Sizwe Thabang Thabo Themba Thulani Tshepo Tumelo Vusi Wandile Xolani Zakhele",
  "Ayanda Bontle Busisiwe Lerato Lindiwe Mbali Naledi Nandi Nokuthula Noluthando Nomvula Palesa Refilwe Sibongile Thandeka Thandi Zanele Zinhle Zodwa",
  "Baloyi Buthelezi Cele Chauke Dlamini Gumede Hadebe Hlongwane Khoza Khumalo Kunene Langa Mabaso Mabena Mabuza Mahlangu Majola Makhanya Maseko Masango Mbatha Mbele Mchunu Mdluli Mhlongo Mkhize Mnguni Modise Mofokeng Mogale Mokoena Molefe Moloi Mthembu Mthethwa Mtshali Ndaba Ndlovu Ngcobo Ngwenya Nkosi Nkuna Ntuli Nxumalo Nyathi Radebe Shabalala Shabangu Sibiya Sithole Tshabalala Vilakazi Xaba Zondi Zulu Zungu Zwane"
);
const AFRIKAANS: Pool = P(
  "Andries Armand Barend Brendon Christiaan Cobus Corné Danie Deon Dewald Divan Eben Ettienne Francois Gerhard Gert Gideon Hannes Heinrich Hendrik Jaco Jacques Jan Janco Johan Juan Kevin Kobus Leon Louis Marius Morné Neil Nico Pieter Riaan Ricardo Rikus Ruan Ruben Schalk Stefan Stephan Theunis Tiaan Werner Wian Willem Wynand Zander",
  "Anika Annelie Anri Carmen Chanel Chantelle Danielle Elmarie Jana Karla Lize Mariska Marli Melissa Nadine Riana Sunette Tanya",
  "Badenhorst Barnard Basson Bekker Bester Bezuidenhout Booysen Bosman Botha Bothma Breytenbach Brits Burger Cilliers Cloete Coetzee Cronje De_Beer De_Bruyn De_Klerk De_Villiers De_Wet Du_Preez Du_Toit Engelbrecht Erasmus Ferreira Fourie Geldenhuys Goosen Greyling Grobler Groenewald Hattingh Human Jonker Jordaan Joubert Kotze Kruger Labuschagne Le_Roux Lombard Lourens Louw Malan Malherbe Marais Maritz Meyer Naude Nel Nortje Olivier Oosthuizen Opperman Potgieter Pretorius Prinsloo Roux Schoeman Scholtz Smit Snyman Steyn Strauss Strydom Swanepoel Swart Theron Van_der_Merwe Van_Niekerk Van_Rensburg Van_Rooyen Van_Wyk Van_Zyl Venter Vermaak Viljoen Visagie Visser Vorster Wessels"
);
const SHONA: Pool = P(
  "Blessing Brighton Farai Fungai Gift Innocent Kudakwashe Kudzai Lovemore Munashe Munyaradzi Ngonidzashe Nyasha Panashe Prosper Simba Tafadzwa Takudzwa Tapiwa Tatenda Tawanda Tendai Tinashe Tinotenda Wellington",
  "Chipo Fadzai Kudzai Nyasha Rudo Rumbidzai Ruvimbo Tariro Tendai Tsitsi Vimbai",
  "Banda Chari Chigumbura Chikowore Chikwanha Chirwa Dube Gumbo Hove Kaseke Machingura Madziva Makoni Mapfumo Maposa Marufu Masakadza Matsikenyeri Mhlanga Mlambo Moyo Mpofu Mushonga Mutasa Muzenda Ncube Ndhlovu Nhamo Nyathi Nyoni Phiri Shumba Sibanda Tshuma Zhou"
);
const KENYAN: Pool = P(
  "Abdi Amos Anthony Baraka Benard Brian Caleb Collins Cyrus Daniel Dennis Duncan Edwin Elijah Emmanuel Erick Evans Felix Fredrick Geoffrey George Gideon Hassan Hillary Isaac Jacob James John Joseph Juma Kelvin Kennedy Kevin Martin Moses Musa Nicholas Patrick Paul Peter Philip Robert Salim Samuel Simon Stephen Timothy Victor Vincent Wycliffe",
  "Agnes Akinyi Brenda Caroline Esther Faith Grace Jane Janet Joyce Lilian Lucy Mary Mercy Nancy Purity Ruth Sharon Sheila Stella Vivian Wambui Wanjiru",
  "Barasa Chege Cheruiyot Gitau Juma Kamau Karanja Kariuki Kibet Kimani Kimutai Kipchumba Kipkemboi Kiplagat Kiprop Kipruto Kiptoo Kirui Koech Korir Langat Macharia Maina Makau Mbugua Muchiri Muriithi Muriuki Musyoka Mutai Mutiso Mutua Mwangi Mwaura Mwenda Ndegwa Ndungu Ngugi Njenga Njoroge Njuguna Nyaga Ochieng Odhiambo Oduor Ogola Okoth Omondi Ondieki Onyango Opiyo Otieno Ouma Owino Rotich Simiyu Tanui Thuo Wafula Wanjala Waweru Wekesa"
);
const UGANDAN: Pool = P(
  "Allan Brian Charles David Denis Derrick Dickson Edgar Emmanuel Farouk Frank Geoffrey Godfrey Hassan Ibrahim Innocent Isaac Ivan Joseph Julius Kenneth Lawrence Mark Moses Musa Patrick Paul Richard Robert Ronald Samuel Sharif Simon Solomon Umar",
  "Agnes Aisha Annet Brenda Christine Doreen Esther Fiona Florence Grace Irene Joan Juliet Mercy Patience Phiona Prossy Sarah Winnie",
  "Asiimwe Bbosa Byamugisha Byaruhanga Kabuye Kaggwa Kakooza Kalema Kalule Kasirye Kasozi Kato Katongole Kayondo Kiggundu Kintu Kirabo Kiwanuka Kyeyune Lubega Lukwago Lule Lutaaya Magezi Mayanja Mubiru Mugabi Mugerwa Mugisha Mukasa Mulindwa Musoke Mutebi Muwanga Muwonge Nsereko Nsubuga Ocen Ochola Odongo Ojok Okello Okot Olara Omara Opio Otim Sempala Ssali Ssemakula Ssentongo Tumusiime Tumwine Waiswa Wasswa"
);
const RWANDAN: Pool = P(
  "Aimable Alexis Callixte Christian Claude Dieudonné Emmanuel Eric Fabrice Fidèle Innocent Jean-Bosco Jean-Claude Jean-Paul Olivier Pacifique Patrick Samuel Théogène Thierry Yves",
  "Aline Chantal Claudine Diane Divine Grâce Jeanne Josiane Solange Yvonne",
  "Bizimana Bizimungu Gasana Gatete Habimana Habyarimana Hakizimana Iradukunda Ishimwe Kamanzi Karangwa Kayitare Mugabo Mugisha Mukiza Munyaneza Nahimana Ndayisaba Niyibizi Niyomugabo Niyonzima Nkurunziza Nsabimana Nsengiyumva Nshimiyimana Ntaganda Rukundo Rutayisire Sibomana Tuyisenge Twagirimana Uwimana Uwizeyimana"
);

// ---------- the Pacific ----------

const SAMOAN: Pool = P(
  "Alapati Apelu Fetu Filipo Ieremia Ioane Iosefa Junior Kelemete Manu Mikaele Paulo Petelo Pita Samuelu Setu Siaosi Tanielu Tavita Toma Tuala Uili Vaea Viliamu",
  "Ana Elena Lagi Lupe Malia Mele Moana Sina Sose Tala Teuila",
  "Afoa Alesana Amosa Asiata Aumua Faleolo Faumuina Fepuleai Fonoti Ioane Lafaele Laulala Leavasa Leiataua Leota Levi Luatua Mailata Mamea Masoe Matagi Matautia Muliaina Nanai Palelei Paulo Perese Salave'a Sapolu Seumalo So'oialo Solomona Su'a Taito Tamapua Tanuvasa Tauiliili Tiatia Toeava Tuala Tufuga Tuigamala Tuiloma Tuimavave Tupai Tupuola Vaega"
);
const TONGAN: Pool = P(
  "Fe'ao Feleti Junior Latu Lopeti Malakai Manu Mosese Paea Pita Saia Samiuela Semisi Siaosi Sione Soane Solomone Sonasi Taniela Tavita Tevita Vili Viliami",
  "Ana Ane Elenoa Kalolaine Lavinia Lesieli Lupe Luseane Malia Mele Milika Ofa Salote Seini Sela Sulieti Tupou Vika",
  "Afeaki Fainga'a Faletau Fatafehi Fifita Finau Fonua Fotuaika Halafihi Havea Hingano Hopoate Hufanga Kata Katoa Kaufusi Kefu Latu Lolohea Lousi Ma'afu Mafi Manu Mataele Moala Moimoi Naufahu Ngauamo Palu Pangai Paongo Piutau Pulu Taione Tatafu Taufa Taukeiaho Taumoepeau Tonga Tu'ipulotu Tu'itavake Tupou Vaipulu Vea Vuna"
);
const FIJIAN: Pool = P(
  "Apisai Asaeli Eroni Filimoni Iliesa Inia Isikeli Joeli Jone Josefa Kini Leone Manasa Mesake Nemani Osea Paula Peni Pita Ratu Sakiusa Semi Seru Setareki Sireli Sitiveni Taniela Tevita Tomasi Vereniki Viliame Waisale",
  "Adi Ana Asenaca Elenoa Lavenia Litia Luisa Merewalesi Miriama Rejieli Salote Sereana Sisilia Vani Vasiti",
  "Botitu Cakau Dakuwaqa Delana Domolailai Kolinisau Kunatani Naholo Naiqama Naivalu Nakarawa Nasilasila Nasove Qera Qovu Raiwalui Ravouvou Rawaqa Rokoduguni Seniloli Talebula Tawake Tikoirotuma Tuisova Vakatawa Vatubua Volavola Vunibaka Waqabaca Waqaniburotu Yato"
);
const MAORI: Pool = P(
  "Dean Hemi Hohepa Hone Ihaia Kai Kauri Manaaki Mikaere Nikau Nikora Pita Rangi Rawiri Ruben Tama Tamati Tane Te_Ariki Tipene Tyson Wiremu",
  "Anahera Aria Aroha Hana Hinemoa Huia Kahu Kiri Maia Marama Mere Moana Ngaio Ngaire Tia Tui",
  "Herangi Hetet Hohaia Horomia Kahui Karaka Karauria Kereama Kingi Kopua Mahuika Manihera Marino Matene Mete Morehu Ngata Nikora Paewai Paki Paora Parata Pohatu Pomare Potae Puketapu Rangihuna Rapana Ratana Rawiri Reihana Ruru Taiaroa Takarangi Tamatea Tamihana Tapsell Te_Aho Te_Huia Te_Kanawa Te_Rangi Te_Whata Tuhiwai Turei Waaka Waititi Whiu Wihongi Winiata"
);
const PAPUAN: Pool = P(
  "Alex David Edwin Francis James John Joe Justin Kato Lawrence Marcus Michael Peter Philip Ronald Samson Simon Stanley Steven Thomas",
  "Agnes Elizabeth Grace Janet Mary Rose Ruth Sarah Theresa",
  "Aiton Amini Asi Bai Eka Genia Ila Kapi Kila Kua Lohia Moide Morea Mou Nou Pala Siaka Tau Temu Toua Vagi Wai Waide Yamo"
);

/** The names of each country's fighters (data/countries.ts says which), and of the smaller communities in it. */
export const NAME_POOLS: Record<string, Mix> = {
  american: [[0.8, US], [0.2, US_BLACK]],
  latino: [[0.7, MEXICAN], [0.24, CARIBBEAN], [0.06, COLOMBIAN]],
  english: [[0.88, ENGLISH], [0.04, YORUBA], [0.03, PAKISTANI], [0.02, JAMAICAN], [0.03, IRISH]],
  scottish: [[1, SCOTTISH]],
  welsh: [[1, WELSH]],
  irish: [[1, IRISH]],
  ulster: [[0.7, IRISH], [0.3, SCOTTISH]],
  jamaican: [[1, JAMAICAN]],
  australian: [[0.84, ENGLISH], [0.05, SAMOAN], [0.03, TONGAN], [0.04, LEVANTINE], [0.02, GREEK], [0.02, SERBO_CROAT]],
  hispanic: [[1, MEXICAN]],
  caribbean: [[1, CARIBBEAN]],
  venezuelan: [[0.6, CARIBBEAN], [0.4, COLOMBIAN]],
  colombian: [[1, COLOMBIAN]],
  ecuadorian: [[1, ECUADORIAN]],
  peruvian: [[1, PERUVIAN]],
  chilean: [[1, CHILEAN]],
  rioplatense: [[1, RIOPLATENSE]],
  spanish: [[1, SPANISH]],
  brazil: [[1, BRAZIL]],
  portuguese: [[0.92, PORTUGUESE], [0.08, ANGOLAN]],
  angolan: [[1, ANGOLAN]],
  french: [[0.84, FRENCH], [0.16, FRENCH_AFRICAN]],
  quebec: [[1, QUEBEC]],
  walloon: [[0.76, WALLOON], [0.14, MAGHREB], [0.1, CONGOLESE]],
  german: [[1, GERMAN]],
  swiss: [[0.88, SWISS], [0.07, SERBO_CROAT], [0.05, ALBANIAN]],
  austrian: [[0.9, AUSTRIAN], [0.07, SERBO_CROAT], [0.03, TURKISH]],
  dutch: [[1, DUTCH]],
  dutchnew: [[0.62, MAGHREB], [0.24, SURINAMESE], [0.14, TURKISH]],
  flemish: [[0.94, FLEMISH], [0.06, MAGHREB]],
  swedish: [[0.88, SWEDISH], [0.06, IRAQI], [0.06, BOSNIAK]],
  norwegian: [[0.94, NORWEGIAN], [0.06, PAKISTANI]],
  danish: [[0.94, DANISH], [0.06, LEVANTINE]],
  finnish: [[1, FINNISH]],
  icelandic: [[1, ICELANDIC]],
  italian: [[1, ITALIAN]],
  greek: [[1, GREEK]],
  russian: [[1, RUSSIAN]],
  ukrainian: [[0.92, UKRAINIAN], [0.08, RUSSIAN]],
  belarusian: [[1, BELARUSIAN]],
  caucasus: [[1, CAUCASUS]],
  polish: [[1, POLISH]],
  czech: [[1, CZECH]],
  slovak: [[1, SLOVAK]],
  serbocroat: [[1, SERBO_CROAT]],
  bosnian: [[0.62, BOSNIAK], [0.38, SERBO_CROAT]],
  bulgarian: [[1, BULGARIAN]],
  macedonian: [[0.76, MACEDONIAN], [0.24, ALBANIAN]],
  albanian: [[1, ALBANIAN]],
  slovene: [[1, SLOVENE]],
  lithuanian: [[1, LITHUANIAN]],
  latvian: [[0.8, LATVIAN], [0.2, RUSSIAN]],
  estonian: [[0.8, ESTONIAN], [0.2, RUSSIAN]],
  romanian: [[1, ROMANIAN]],
  hungarian: [[1, HUNGARIAN]],
  georgian: [[1, GEORGIAN]],
  armenian: [[1, ARMENIAN]],
  azeri: [[1, AZERI]],
  kazakh: [[0.88, KAZAKH], [0.12, RUSSIAN]],
  kyrgyz: [[1, KYRGYZ]],
  uzbek: [[1, UZBEK]],
  turkmen: [[1, TURKMEN]],
  tajik: [[1, TAJIK]],
  persian: [[1, PERSIAN]],
  afghan: [[1, AFGHAN]],
  turkish: [[1, TURKISH]],
  maghreb: [[1, MAGHREB]],
  egyptian: [[1, EGYPTIAN]],
  levantine: [[1, LEVANTINE]],
  iraqi: [[1, IRAQI]],
  gulf: [[1, GULF]],
  hebrew: [[1, HEBREW]],
  indian: [[0.62, INDIAN_NORTH], [0.16, INDIAN_SOUTH], [0.22, INDIAN_NORTHEAST]],
  pakistani: [[1, PAKISTANI]],
  japanese: [[1, JAPANESE]],
  korean: [[1, KOREAN]],
  chinese: [[1, CHINESE]],
  taiwanese: [[1, TAIWANESE]],
  cantonese: [[1, CANTONESE]],
  mongolian: [[1, MONGOLIAN]],
  filipino: [[1, FILIPINO]],
  thai: [[1, THAI]],
  vietnamese: [[1, VIETNAMESE]],
  indonesian: [[0.42, JAVANESE], [0.16, SUNDANESE], [0.12, BATAK], [0.12, EAST_INDONESIAN], [0.08, MINANG], [0.07, BALINESE], [0.03, SINO_INDONESIAN]],
  malaysian: [[0.64, MALAY], [0.2, SINO_MALAY], [0.09, TAMIL], [0.07, BORNEAN]],
  singaporean: [[0.72, SINO_MALAY], [0.17, MALAY], [0.11, TAMIL]],
  burmese: [[1, BURMESE]],
  nigerian: [[0.42, IGBO], [0.4, YORUBA], [0.18, HAUSA]],
  ghanaian: [[1, GHANAIAN]],
  cameroonian: [[1, CAMEROONIAN]],
  congolese: [[1, CONGOLESE]],
  senegalese: [[1, SENEGALESE]],
  ivorian: [[1, IVORIAN]],
  southafrican: [[0.54, NGUNI], [0.36, AFRIKAANS], [0.1, ENGLISH]],
  zimbabwean: [[0.92, SHONA], [0.08, NGUNI]],
  kenyan: [[1, KENYAN]],
  ugandan: [[1, UGANDAN]],
  rwandan: [[1, RWANDAN]],
  islander: [[0.5, MAORI], [0.27, SAMOAN], [0.15, TONGAN], [0.08, FIJIAN]],
  samoan: [[1, SAMOAN]],
  tongan: [[1, TONGAN]],
  fijian: [[0.7, FIJIAN], [0.3, INDIAN_NORTH]],
  papuan: [[1, PAPUAN]],
};

const NICKNAMES = [
  "The Hammer", "Bulldog", "The Assassin", "Lights Out", "The Machine", "Iron", "The Natural", "Pitbull", "The Phenom", "Showtime",
  "The Spider", "Thunder", "The Viking", "Kid Dynamite", "The Reaper", "Smokin'", "The Gentleman", "Bad Boy", "The Eagle", "Tank",
  "The Silent Assassin", "Hurricane", "Lionheart", "The Butcher", "The Sniper", "Rocky", "Cyclone", "The Professor", "Mamba", "Wolverine",
  "The Animal", "Psycho", "Samurai", "The Prodigy", "Bones", "El Toro", "The Matador", "The Panther", "Cobra", "Rhino",
  "The Beast", "Diamond", "Thug", "Stone", "The Truth", "Blessed", "Gamebred", "Chaos", "The Ghost", "Hitman",
  "The Bear", "Tiger", "Hellboy", "Platinum", "Bam Bam", "The Monster", "Mr. Wonderful", "The Ox", "Dynamite", "Sugar",
  "The Shark", "Bazooka", "The Python", "Razor", "Typhoon", "The Barbarian", "Steel", "Wildcat", "Lionness", "The Rose",
];

// ---------- a woman's surname ----------

const ova = (s: string) => (/(ov|ev|yev|in|yn)$/.test(s) ? s + "a" : /tsky$|sky$/.test(s) ? s.replace(/y$/, "aya") : s);
const WOMENS = new Map<Pool, (s: string) => string>([
  [RUSSIAN, ova],
  [CAUCASUS, ova],
  [AZERI, ova],
  [KAZAKH, ova],
  [KYRGYZ, ova],
  [UZBEK, ova],
  [TURKMEN, ova],
  [TAJIK, ova],
  [BULGARIAN, ova],
  [UKRAINIAN, (s) => (/yi$/.test(s) ? s.replace(/yi$/, "a") : s)],
  [BELARUSIAN, (s) => (/ou$/.test(s) ? s.replace(/ou$/, "ava") : /au$/.test(s) ? s.replace(/au$/, "ava") : /ski$/.test(s) ? s.replace(/ski$/, "skaya") : s)],
  [MACEDONIAN, (s) => (/ski$/.test(s) ? s.replace(/ski$/, "ska") : /ev$/.test(s) ? s + "a" : s)],
  [POLISH, (s) => s.replace(/ski$/, "ska").replace(/cki$/, "cka").replace(/dzki$/, "dzka")],
  [CZECH, (s) => czech(s)],
  [SLOVAK, (s) => czech(s)],
  [LITHUANIAN, (s) => s.replace(/(as|is|ys|us)$/, "ienė")],
  [LATVIAN, (s) => s.replace(/š$/, "a").replace(/s$/, "a")],
  [ICELANDIC, (s) => s.replace(/son$/, "dóttir")],
  [GREEK, (s) => s.replace(/(opoul)os$/, "$1ou").replace(/(id|iad|ak|ann|ar)is$/, "$1i").replace(/(ch|vr|mar|ok|pan|vad)os$/, "$1ou").replace(/as$/, "a")],
  [JAVANESE, (s) => (/awan$/.test(s) ? s.replace(/awan$/, "awati") : /putr[ao]$/.test(s) ? s.replace(/putr[ao]$/, "putri") : s)],
  [BALINESE, (s) => (/awan$/.test(s) ? s.replace(/awan$/, "awati") : s === "Saputra" ? "Saputri" : s)],
]);

function czech(s: string): string {
  if (/(ová|á|í)$/.test(s)) return s;
  if (/ý$/.test(s)) return s.replace(/ý$/, "á");
  if (/[ao]$/.test(s)) return s.replace(/[ao]$/, "ová");
  if (/ec$/.test(s)) return s.replace(/ec$/, "cová");
  if (/[eě]k$/.test(s)) return s.replace(/[eě]k$/, "ková");
  return s + "ová";
}

/** Full names that belong to somebody famous, most of them fighters: nobody made up gets one. */
const TAKEN = new Set(
  words(
    "Tony_Ferguson Anderson_Silva Evan_Tanner Mark_Coleman Renan_Ferreira Alexander_Gustafsson Mark_Hunt Kevin_Jackson Pete_Williams Michel_Pereira Ricky_Simon Thiago_Santos Max_Griffin Alex_Oliveira Marina_Rodríguez Damon_Jackson Ricardo_Ramos Gabriel_Benítez Natália_Silva Blagoy_Ivanov Michael_Page Will_Brooks Larissa_Pacheco Matt_Brown Alexis_Davis Diego_Sánchez Diego_Brandão Douglas_Lima Ronaldo_Souza Rong_Zhu Greg_Hardy John_Dodson Vanessa_Porto Magomed_Magomedkerimov Askar_Askarov Takashi_Sato Rory_MacDonald Megan_Anderson Jason_Jackson Joe_Warren Ross_Pearson Spencer_Fisher Cole_Miller Erick_Silva Thiago_Silva Thiago_Alves Júlia_Ávila Satoshi_Ishii Matt_Hughes Amanda_Nunes Dan_Henderson Ben_Henderson Tim_Kennedy Jake_Shields Michael_Johnson Dan_Miller John_McCarthy Miguel_Torres Brandon_Vera Antônio_Silva Rodrigo_Nogueira Paulo_Costa Jorge_Rivera Shinya_Aoki Masato_Kobayashi Naoya_Ogawa Naoya_Inoue Takuma_Inoue Ryota_Murata Dong-hyun_Kim Tae-hyun_Bang Ji-sung_Park Min-jae_Kim Ming_Yao Na_Li Salvador_Sánchez Julio_Chávez Rafael_Márquez Juan_Márquez Marco_Barrera Erick_Morales Óscar_Valdez Miguel_Cotto Wilfredo_Gómez Héctor_Camacho Carlos_Ortiz Iván_Calderón Roberto_Durán Pedro_Martínez David_Ortiz Juan_Soto Fidel_Castro Raúl_Castro Sergio_Martínez Marcos_Maidana Juan_Riquelme Enzo_Fernández Julián_Álvarez Lautaro_Martínez Emiliano_Martínez Lisandro_Martínez Luis_Suárez Luis_Díaz Carlos_Valderrama Pablo_Escobar Andrés_Escobar David_Ospina Miguel_Lora Arturo_Vidal Alexis_Sánchez Claudio_Bravo Iván_Zamorano Marcelo_Ríos Claudio_Pizarro Antonio_Valencia Rafael_Correa Hugo_Chávez Miguel_Cabrera Javier_Hernández Hugo_Sánchez Jorge_Campos Guillermo_Ochoa Raúl_Jiménez Carlos_Santana Vicente_Fernández Miguel_Hidalgo Benito_Juárez Francisco_Villa Felipe_Calderón Enrique_Peña Carlos_Salinas Joaquín_Guzmán Sergio_Ramos Sergio_García Fernando_Alonso Fernando_Torres Raúl_González David_Villa David_Silva Xavi_Hernández Xavi_Alonso Marc_Márquez Jorge_Lorenzo Jorge_Martín Pedro_Sánchez Pablo_Iglesias Enrique_Iglesias Alejandro_Valverde Mikel_Merino David_Ferrer Carolina_Marín Rui_Costa Bruno_Fernandes Bernardo_Silva Rúben_Dias Rúben_Neves Rúben_Amorim Diogo_Costa Nuno_Mendes Nuno_Gomes António_Costa Fernando_Santos Jorge_Jesus Gonçalo_Ramos Lucas_Moura Gabriel_Jesus Gabriel_Medina Gabriel_Magalhães Gabriel_Barbosa Bruno_Guimarães Paulo_Coelho Rafaela_Silva Mayra_Aguiar Rayssa_Leal Wagner_Moura Fernanda_Torres Oscar_Schmidt Leandro_Barbosa Alex_Pereira Laurent_Blanc Tony_Parker Lucas_Hernández Thomas_Müller Michael_Schumacher Timo_Werner Julian_Brandt Marco_Odermatt Rico_Verhoeven Dries_Mertens Zlatan_Ibrahimović Henrik_Larsson Magnus_Carlsen Christian_Eriksen Simon_Kjær Mads_Mikkelsen Mette_Frederiksen Patrik_Laine Hafþór_Björnsson Magnús_Magnússon Jón_Sigurðsson Paolo_Rossi Matteo_Messina Giuseppe_Conte Mario_Monti Federica_Pellegrini Antonio_Conte Giovanni_Parisi Dmitri_Medvedev Aleksandr_Volkov Aleksandr_Popov Sergei_Kovalev Denis_Lebedev Ruslan_Chagaev Muslim_Magomaev Nikita_Krylov Danil_Medvedev Anatoly_Karpov Ramazan_Emeev Leonid_Kuchma Leonid_Kravchuk Oleksandr_Zinchenko Robert_Lewandowski Andrzej_Duda Krzysztof_Włodarczyk Krzysztof_Głowacki Petr_Čech Václav_Havel Miloš_Zeman Jelena_Janković Nikola_Jokić Nikola_Jović Bojan_Bogdanović Dejan_Stanković Nemanja_Matić Branislav_Ivanović Aleksandar_Mitrović Dušan_Tadić Luka_Jović Slobodan_Milošević Dragan_Stojković Mirko_Filipović Rumen_Radev Jan_Oblak Goran_Dragić Arvydas_Sabonis Domantas_Sabonis Jonas_Valančiūnas László_Papp Viktor_Orbán Péter_Magyar Imre_Nagy Irakli_Kobakhidze Lasha_Bekauri Giorgi_Mikautadze Levon_Ter-Petrosyan Tigran_Petrosyan Artur_Aleksanyan Rustam_Orujov Heydar_Aliyev Ilya_Ilyin Emomali_Rahmonov Ali_Karimi Hassan_Yazdani Ashraf_Ghani Arda_Turan Arda_Güler Burak_Yılmaz Süleyman_Soylu Fatih_Akın Mohamed_Morsy Mohamed_Naguib Hossam_Hassan Youssef_Chahine Ramy_Ashour Tamer_Hosny Rafic_Hariri Mahmoud_Darwish Mohammed_Salman Rohit_Sharma Kapil_Sharma Ravi_Dahiya Sakshi_Malik Sunil_Kumar Akshay_Kumar Salman_Khan Aamir_Khan Imran_Khan Shahid_Afridi Arjun_Kapoor Anil_Kapoor Sonam_Kapoor Shoaib_Akhtar Shoaib_Malik Shohei_Otani Hideo_Kojima Shigeru_Miyamoto Shinji_Okazaki Keisuke_Honda Yuji_Nagata Kenta_Kobayashi Kenta_Maeda Yusei_Kikuchi Yuki_Ishikawa Yuta_Watanabe Kosei_Inoue Joko_Widodo Budi_Gunawan Taufik_Hidayat Hendra_Setiawan Rudi_Hartono Bambang_Pamungkas Agung_Laksono Aji_Santoso Yoga_Pratama Rio_Haryanto Ramon_Magsaysay Christian_Bautista Aung_San Khin_Nyunt Min_Hlaing Asafa_Powell Yohan_Blake Lennox_Lewis Donovan_Bailey Leon_Bailey Randy_Moss John_Kennedy James_Monroe James_Carter Jimmy_Carter James_Brown James_Dean John_Adams John_Tyler John_Lennon Michael_Jordan Michael_Jackson Michael_Myers Michael_Douglas Michael_Collins Michael_Scott Kevin_Hart Kevin_Nash Kevin_Owens Chris_Brown Chris_Evans Chris_Pratt Chris_Tucker Chris_Martin Matt_Hardy Will_Smith Paul_Newman Paul_Walker Paul_George Paul_Pierce Tom_Hardy Tom_Holland Tom_Jones Tom_Watson Ryan_Reynolds Ryan_Garcia Ryan_Hall Ryan_Ford Steve_Austin Steve_Nash Steve_Martin Steve_Cooper Steve_Smith Scott_Hall Sam_Smith Rob_Lowe Ricky_Martin Ricky_Burns Owen_Hart Owen_Wilson Owen_Farrell Nick_Cannon Neil_Armstrong Neil_Young Mason_Greenwood Mark_Henry Mark_Hughes Mark_Schultz Luke_Perry Luke_Shaw Louis_Armstrong Liam_Smith Liam_Gallagher Liam_Payne Liam_Harrison Lewis_Hamilton Lance_Armstrong Lance_Palmer Kyle_Walker Kurt_Russell Kurt_Warner Keith_Richards Justin_Thomas Josh_Taylor Josh_Allen Joe_Hart Joe_Cole Joe_Riggs Jesse_Owens Jesse_James Jeremy_Hunt Jack_Black Jack_White Jack_Johnson Jack_Dempsey Jack_Ryan Jack_Daniels Isaac_Newton Ian_Wright Ian_Freeman Ian_Thorpe Henry_Ford Henry_Cooper Harry_Potter Greg_Jackson Greg_Norman Grant_Hill George_Harrison George_Lucas Elliot_Page Dustin_Hoffman Dustin_Johnson Dean_Martin Dean_Henderson Dan_Hardy Dan_Brown Dan_Carter Craig_Jones Cody_Rhodes Charlie_Brown Charlie_Kirk Caleb_Williams Brett_Rogers Brad_Pickett Billy_Graham Billy_Robinson Ben_Rothwell Ben_Saunders Ben_Johnson Ben_Foster Ben_White Ben_Shapiro Ben_Franklin Ben_Stokes Austin_Matthews Andy_Cole Andy_Robertson Alex_Ferguson Alex_Morgan Alex_Turner Alex_Jones Adam_Smith Adam_West Adam_Cole Aaron_Ramsey Aaron_Simpson Aaron_Riley Aaron_Carter Amy_Adams Ashley_Young Ashley_Cole Brittany_Murphy Brooke_Shields Emma_Stone Emma_Watson Emma_Roberts Emma_Thompson Grace_Jones Jackie_Robinson Jackie_Kennedy Jackie_Stewart Jamie_Oliver Jennifer_Lopez Jessica_Aguilar Julia_Roberts Kate_Moss Kate_Middleton Kate_Hudson Katie_Price Katie_Holmes Katie_Taylor Katie_Hopkins Kelly_Holmes Leah_Williamson Lily_Allen Lily_Collins Lisa_Simpson Megan_Fox Michelle_Williams Morgan_Freeman Natalie_Wood Rebecca_Black Taylor_Swift Taylor_Fritz Whitney_Houston Zoe_Ball Antoine_Walker Curtis_Jackson Derrick_Rose Derrick_Henry Dwayne_Johnson Isaiah_Thomas Isaiah_Washington Jermaine_Jackson Lamar_Jackson Marcus_Allen Quincy_Jones Reggie_Jackson Rodney_King Terrell_Davis Vernon_Davis Emeka_Okafor El_Hadji_Diouf Demba_Ba Moussa_Sissoko Moussa_Dembélé Ousmane_Dembélé Ousmane_Sonko Abdoulaye_Wade Oumar_Kane Yaya_Touré Seydou_Keïta Alassane_Ouattara Siphiwe_Tshabalala Francois_Botha Francois_Steyn Morné_Steyn Schalk_Burger Pieter_Botha Louis_Botha Louis_Oosthuizen Andries_Pretorius Christiaan_Barnard Shane_Watson Danny_Green Brendan_Gleeson Cillian_Murphy Shane_Long Seamus_Coleman Paul_McGrath Aisling_Daly Sinead_O'Connor Martin_McGuinness Martin_O'Neill Kevin_Barry Liam_Brady Andrew_Robertson Gordon_Brown Ewan_McGregor David_Tennant David_Cameron Duncan_Ferguson Craig_Gordon Scott_Harrison Scott_Brown Isla_Fisher Gareth_Edwards Gareth_Thomas Geraint_Thomas Rhys_Williams Dylan_Thomas Huw_Edwards Cerys_Matthews Carwyn_Jones Gary_Barlow Graham_Norton Graham_Potter Leon_Edwards Martin_Freeman Martin_Lewis Danny_Rose Danny_Williams Eddie_Hall Eddie_Murphy Tommy_Cooper Tommy_Morrison Tommy_Robinson Stephen_King Stephen_Thompson Stephen_Lawrence Ronnie_Wood Ronnie_Barker Ronnie_Coleman Arthur_Miller Archie_Moore Bradley_Cooper Bradley_Walsh Florence_Welch Gemma_Collins Marco_Rubio Cristina_Fernández Alberto_Fernández Ricardo_Lagos Pedro_Castillo Alan_García Luis_Arce Iván_Duque Álvaro_Uribe César_Gaviria Antonio_Cervantes Rodrigo_Valdez"
  )
);

/**
 * A name from a country's list: one throw picks the tradition and the first name, the next the
 * last name of the same tradition.
 */
export function makeName(rng: Rng, names: string, sex: Sex): { first: string; last: string } {
  const mix = NAME_POOLS[names] ?? NAME_POOLS.american;
  let u = rng.next() * mix.reduce((s, x) => s + x[0], 0);
  let at = 0;
  while (at < mix.length - 1 && u >= mix[at][0]) u -= mix[at++][0];
  const [share, pool] = mix[at];
  const list = sex === "F" ? pool.f : pool.m;
  const first = list[Math.min(list.length - 1, Math.floor((u / share) * list.length))];
  let last = rng.pick(pool.l);
  // Nobody is called Thomas Thomas, or Anderson Silva again: the next surname on the list.
  for (let k = 0; k < 9 && (last === first || TAKEN.has(`${first} ${last}`)); k++) last = pool.l[(pool.l.lastIndexOf(last) + 1) % pool.l.length];
  if (sex === "F") last = WOMENS.get(pool)?.(last) ?? last;
  return { first, last };
}

export function makeNickname(rng: Rng): string {
  return rng.pick(NICKNAMES);
}
