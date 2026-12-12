// One day per decision. Amounts in this fictional economy are whole dollars.
const Sim=(()=>{
const cash=n=>'$'+Math.abs(n).toLocaleString('en-US')
const names={cash:'Cash',debt:'Debt',health:'Health',morale:'Morale',solidarity:'Solidarity'}
const pad=d=>String(d).padStart(2,'0')
const create=()=>({
 day:1,cash:420,debt:18450,health:80,morale:65,solidarity:10,
 wage:790,rent:650,expenses:32,loans:0,interest:0,paidRent:0,earned:0,
 union:false,coOp:false,end:'',deck:shuffle(),orders:Array.from({length:30},(_,i)=>i?Math.floor(Math.random()*6):0),log:[
 [1,'Your shift starts at 8. So does the bus service.'],
 [1,'Payday is day 7. You’ll get $790. Your landlord gets $650 of it.'],
 [1,'You start with $420 and a degree that cost you $18,450.']
 ]
})
const A=(label,changes,story,extra={})=>({label,changes,story,extra})
const scene=(category,title,prompt,...choices)=>({category,title,prompt,choices})
const days=[
scene('Workplace','Clock out. Keep working.',
 'Your boss wants four hours of unpaid overtime. He says you’re a family. His actual family is in Cancun.',
 A('Work for free',{health:-12,morale:-6},'You worked until midnight. He sent a thumbs-up.'),
 A('Clock out at five',{cash:-60,morale:5},'Your next shift got cut. Pure coincidence.'),
 A('Walk out together',{cash:-85,solidarity:15},'Five of you walked out. Now you have a group chat.')),
scene('Healthcare','The tooth has a deductible.',
 'Your dentist can save the tooth. Your insurer considers chewing a luxury.',
 A('Pay up front',{cash:-245,health:12},'You can eat solids again. Affording them is another matter.'),
 A('Finance the filling',{debt:385,health:10},'You’ll finish paying for it before the warranty expires. Maybe.'),
 A('Wait it out',{health:-17,morale:-4},'It stopped hurting. That is apparently a bad sign.')),
scene('Housing','The ceiling is raining.',
 'Your landlord closed your maintenance ticket. Technically, the bucket does count as an amenity.',
 A('Hire a plumber',{cash:-175,morale:8},'You paid to improve someone else’s asset.'),
 A('Rotate buckets',{health:-9,morale:-7},'The mold has a better lease than you do.'),
 A('Call the tenants',{cash:-50,solidarity:10},'You split a callout fee and found twelve identical leaks.')),
scene('Side hustle','Be your own boss.',
 'A delivery app offers a $120 bonus for 25 trips tonight. Your own boss turns out to be a real asshole.',
 A('Chase the bonus',{cash:120,health:-17},'You made the bonus. The stairs won.'),
 A('Take two orders',{cash:42,morale:-6},'A customer tipped you a paragraph about hustle.'),
 A('Go to bed',{health:8,morale:4},'Eight hours of sleep. A radical act of theft.')),
scene('Cost of living','The egg is now artisanal.',
 'The supermarket has locked up the baby formula, the razors and, for reasons nobody can explain, the lentils.',
 A('Get groceries',{cash:-85,health:12},'You bought vegetables and felt briefly middle class.'),
 A('Dinner is coffee',{cash:12,health:-10},'You saved on dinner. Your hands won’t stop shaking.'),
 A('Cook in bulk',{cash:-40,solidarity:9},'A neighbor brought rice. You fed half the floor.')),
scene('Surveillance','Your bladder is off target.',
 'A new productivity dashboard flags bathroom breaks longer than 90 seconds. The CEO has a private bathroom.',
 A('Skip the water',{health:-9,cash:45},'You won a productivity bonus and a headache.'),
 A('Take your time',{cash:-28,morale:5},'They docked your pay down to the second.'),
 A('Compare times',{morale:-6,solidarity:12},'The entire shift agreed to go at 2:15.')),
s=>scene('Rent day','A small adjustment.',
 'A private equity firm bought your building. The lobby got a succulent. Rent goes up $75 a week unless you fight it.',
 A('Sign the lease',{morale:-10},'The plant is plastic. Rent went up $75.',{rent:75}),
 A('Buy a rent freeze',{cash:-170},'You paid $170 to keep the price the same.'),
 s.solidarity>=30?A('Fight the hike',{solidarity:8,morale:8},'Thirty signatures killed the rent hike.'):A('Limit hike to $35',{cash:-45,morale:-5},'The filing fee bought you a smaller hike of $35.',{rent:35})),
scene('Credit','Pre-approved for misery.',
 'The bank offers to raise your credit limit. Below the offer is an ad for a course on living within your means.',
 A('Cash advance',{cash:250,debt:350},'You borrowed from next month. Next month is furious.'),
 A('Pay down debt',{cash:-140,debt:-140},'The number got smaller for a minute.'),
 A('Shred the letter',{morale:3},'The confetti was free.')),
scene('Workplace','The pizza party.',
 'Your team generated $2 million in profit. Management ordered three medium pizzas. One is for management.',
 A('Fill a lunchbox',{cash:20,health:4},'Lunch and dinner came out of the same cardboard box.'),
 A('Ask for a raise',{morale:-9,cash:60},'You got a one-time retention bonus. It was taxed.'),
 A('Pass a petition',{solidarity:10,morale:3},'Someone wrote “a living wage” on the feedback form.')),
scene('Transport','Your car needs surgery.',
 'The check engine light has been on so long it feels like a friend. Your friend would like $320.',
 A('Use the card',{debt:320,morale:5},'The car runs. So does the interest.'),
 A('Ride the bus',{cash:-32,health:-7},'Two transfers and a mile on foot. Each way.'),
 A('Start a carpool',{cash:-55,solidarity:10},'Four workers found out they all live on the same block.')),
scene('Healthcare','Please hold.',
 'Your insurance appeal is due today. Estimated wait time is four hours. Your lunch break is twelve minutes.',
 A('Miss a shift',{cash:-115,debt:-420},'The claim was approved by a human being. Both of you cried.'),
 A('Give up',{debt:225,morale:-7},'You owe $225 for being told you owe $225.'),
 A('Call on the job',{health:-8,morale:-5},'You cleared it between customers. You didn’t eat.')),
scene('Public services','Shade is a premium feature.',
 'The city sold the park. The new owners offer a monthly pass to sit beneath the tree your taxes planted.',
 A('Pay for shade',{cash:-40,health:8},'You rented a bench for an afternoon.'),
 A('Stay indoors',{morale:-7},'The weather was beautiful on your lock screen.'),
 A('Host a sit-in',{solidarity:12,health:-6},'The fence stayed up. So did the picnic.')),
scene('Side hustle','Everything must go.',
 'A resale app wants you to monetize the clutter in your home. The clutter includes your guitar.',
 A('Sell the guitar',{cash:185,morale:-15},'You sold the last thing you did for fun.'),
 A('Play for tips',{cash:38,morale:5},'A kid danced. His mother left five bucks.'),
 A('Play a benefit',{solidarity:12,morale:5},'The strike fund just bought its first megaphone.')),
s=>scene('Payday','The union vote.',
 'HR hired a consultant at $900 an hour to explain why the company can’t afford the union’s $150 weekly raise.',
 A('Sell your vote',{cash:330,solidarity:-30},'They bought your vote for 22 minutes of consultant time.'),
 A('Abstain',{morale:-8},'The vote failed by one. The consultant got a bonus.'),
 s.solidarity>=45?A('Vote yes',{morale:12,solidarity:8},'You won a union and an extra $150 every payday.',{union:true,wage:150}):A('Vote yes',{solidarity:16,morale:-5},'You lost this round. Sixteen people stayed to plan the next one.')),
scene('Workplace','Train your replacement.',
 'Management needs you to narrate every task for an AI pilot. It already knows how to send layoff emails.',
 A('Record it all',{cash:175,morale:-14},'The model learned your job. You learned its hourly rate.'),
 A('Decline politely',{cash:-50,morale:6},'You were marked “resistant to innovation.”'),
 A('Demand a vote',{health:-8,solidarity:13},'The pilot is on hold pending a meeting about meetings.')),
scene('Utilities','Your lights have a surge price.',
 'A heat wave hit. The electric company would like to remind you that keeping the fridge on is a choice.',
 A('Run the AC',{cash:-130,health:14},'You slept through the night. The meter didn’t.'),
 A('Sweat it out',{health:-15,morale:-4},'Your apartment reached a lovely medium rare.'),
 A('Share a room',{cash:-45,solidarity:8},'Six neighbors, one AC unit and a very tired extension cord.')),
scene('Family','Mom called twice.',
 'Mom’s care home has started charging for help getting out of bed. The invoice calls it a mobility experience.',
 A('Cover the bill',{cash:-165,morale:10},'She got to have breakfast by the window.'),
 A('Put it on credit',{debt:195,morale:4},'You financed a trip from the bed to the chair.'),
 A('Help her yourself',{health:-12,morale:8},'You missed sleep. You also heard her laugh.')),
scene('Consumer rights','Cancel anytime.*',
 'You found a $39 monthly charge for a gym that closed three years ago. Cancellations must be made in person.',
 A('Eat the charge',{cash:-39,morale:-4},'Your longest relationship is with a direct debit.'),
 A('Dispute it',{cash:78,morale:-9},'Two hours of hold music won you two refunds.'),
 A('Join the lawsuit',{solidarity:8,cash:4},'Your share of the settlement is four actual dollars.')),
scene('Workplace','Unlimited time off.',
 'There are no formal limits on vacation. There’s just a spreadsheet ranking everyone by how little they use.',
 A('Take the day',{health:14,morale:9},'The spreadsheet turned red. The sky was blue.'),
 A('Work a double',{cash:165,health:-16},'You won employee of the week. The prize is another shift.'),
 A('Cover a friend',{health:-7,solidarity:13},'A coworker made it to his daughter’s recital.')),
scene('Banking','A fee for being broke.',
 'Your bank charged an overdraft fee on a pending charge it later reversed. The fee has cleared beautifully.',
 A('Pay it',{cash:-45},'The bank appreciates your contribution.'),
 A('Call the bank',{morale:-8},'The fee is gone. So is your evening.'),
 A('Switch banks',{cash:55,morale:-5},'A credit union paid you to leave.')),
s=>scene('Rent day','The building is for sale.',
 'Your landlord wants to turn the building into vacation rentals. Buying it together would cut your rent by $200 a week.',
 A('Take hush money',{cash:240,solidarity:-25},'You signed away your objections to the conversion.'),
 A('Start packing',{cash:-90,morale:-9},'You bought boxes. Every listing has the same landlord.'),
 s.solidarity>=60?A('Form a co-op',{cash:-150,morale:15},'You bought a share. Weekly rent falls by $200.',{coOp:true,rent:-200}):A('Delay the sale',{solidarity:12,health:-7},'You won a delay. You’ll need more neighbors for a buyout.')),
scene('Healthcare','The ambulance has a tip screen.',
 'You fainted on the platform. A stranger called an ambulance before you could tell them how much you earn.',
 A('Ride to the ER',{debt:1450,health:30},'They treated the dehydration. The bill is itemized.'),
 A('Find a clinic',{cash:-155,health:15},'You paid the cash rate and got a sandwich.'),
 A('Go back to work',{cash:50,health:-15},'Your supervisor praised your dedication from a safe distance.')),
scene('Side hustle','Blood money.',
 'The plasma center across from the factory has extended its hours to match the shift change.',
 A('Sell plasma',{cash:90,health:-10},'You left a little lighter in every sense but one.'),
 A('Go home',{health:6},'You kept all of yourself today.'),
 A('Bring snacks',{cash:-32,solidarity:10},'Nobody had to walk home dizzy and alone.')),
scene('Housing','The luxury of laundry.',
 'Your laundry room now requires an app, a wallet with a $25 minimum and permission to see your contacts.',
 A('Load the wallet',{cash:-25,morale:-4},'You have clean socks and seventeen cents you’ll never get back.'),
 A('Wash by hand',{health:-7},'The sink is free. Your back has some complaints.'),
 A('Share an account',{cash:-8,solidarity:6},'One login now serves eleven apartments.')),
scene('Workplace','Praise in lieu of pay.',
 'A colleague got fired for discussing wages. You discover the new hire makes $6 more an hour than you.',
 A('Demand back pay',{cash:180,morale:-8},'Payroll corrected a “clerical error.” For you.'),
 A('Keep quiet',{morale:-12},'The new hire is next month’s veteran.'),
 A('Publish the rates',{solidarity:18,cash:-70},'Every rate is on the fridge. Nobody is eating lunch quietly.')),
scene('Cost of living','The food bank needs ID.',
 'The line stretches around the block. The person checking eligibility is your old high school economics teacher.',
 A('Stand in line',{cash:68,health:-6},'You saved a grocery trip. She slipped in extra fruit.'),
 A('Volunteer',{solidarity:12,morale:9},'You packed boxes next to your upstairs neighbor.'),
 A('Buy dinner',{cash:-48,health:8},'There was enough left over for lunch.')),
scene('Housing','A room with a view.',
 'A friend got priced out of their apartment. Your living room has a couch and a stunning view of a brick wall.',
 A('Charge rent',{cash:200,solidarity:-12},'You became somebody’s landlord. It took one couch.'),
 A('Split expenses',{cash:75,solidarity:5},'For once the grocery math worked out.'),
 A('Offer it free',{solidarity:15,morale:7},'Your friend slept for fourteen hours straight.')),
s=>scene('Payday','Record profits. Mass layoffs.',
 'The company plans to cut a quarter of the staff. The CEO calls it a difficult day from the deck of his second yacht.',
 A('Take severance',{cash:270,morale:-18},'You took the check. Your login expired before the meeting ended.',{exit:true}),
 A('Absorb the work',{health:-15,morale:-10},'You now have three jobs and one salary.'),
 s.union||s.solidarity>=75?A('Shut it down',{cash:-100,solidarity:12},'The line stopped. The layoffs were reversed by lunch.',{saved:true}):A('Picket outside',{cash:-115,solidarity:18},'A reporter showed up. The company found its first bad headline.')),
scene('The economy','A rising tide.',
 'The stock market just hit an all-time high. Your bank asks if you’d like to round up your purchases to help the poor.',
 A('Round up',{cash:-24,morale:3},'The bank put its name on the donation.'),
 A('Keep the change',{morale:2},'You correctly identified yourself as the intended beneficiary.'),
 A('Fund mutual aid',{cash:-85,solidarity:13},'Someone’s electricity stayed on tonight.')),
s=>scene('Final day','Who owns tomorrow?',
 'The block is meeting to decide what comes next. Across town a recruiter is offering a signing bonus to break up the meeting.',
 A('Take the money',{cash:650,solidarity:-55},'The deposit cleared before the folding chairs were put away.',{sold:true}),
 A('Go home',{health:8,morale:5},'You made it through the month. You set the alarm for six.'),
 s.solidarity>=80?A('Call a strike',{cash:-125,morale:18},'The entire district walked out at dawn. This time, the bosses waited.',{strike:true}):A('Keep organizing',{solidarity:10,morale:7},'Twenty more chairs are on order for next month.',{organize:true}))
]

function shuffle(){
 const d=days.map((_,i)=>i)
 for(const [from,to] of [[1,5],[7,12],[14,19],[21,26]]){
  for(let i=to;i>from;i--){
   const j=from+Math.floor(Math.random()*(i-from+1));[d[i],d[j]]=[d[j],d[i]]
  }
 }
 return d
}
function current(s){
 const item=days[s.deck[s.day-1]]
 const event=typeof item==='function'?item(s):item
 const threshold={7:30,14:45,21:60,28:75,30:80}[s.day]
 const order=['012','021','102','120','201','210'][s.orders?.[s.day-1]||0]
 return {...event,choices:[...order].map(i=>event.choices[i]),threshold:(s.day===28&&s.union)?0:threshold}
}
function advance(s,i){
 if(s.end)return
 const action=current(s).choices[i]
 if(!action)return
 const log=message=>s.log.unshift([s.day,message])
 const start={...s}
 for(const [key,n] of Object.entries(action.changes)){
  s[key]=key==='cash'||key==='debt'?s[key]+n:Math.max(0,Math.min(100,s[key]+n))
 }
 for(const [key,v] of Object.entries(action.extra)){
  if(typeof v==='number')s[key]+=v
  else s[key]=v
 }
 const notes=[],alerts=[]
 if(s.day%7===0){
  const cost=Math.ceil(s.debt/100)
  s.interest+=cost;s.debt+=cost;s.paidRent+=s.rent;s.earned+=s.wage
  s.cash+=s.wage-s.rent
  notes.push('Pay +'+cash(s.wage)+' · Rent −'+cash(s.rent)+' · Interest +'+cash(cost)+' debt.')
  if(s.debt>=20000){
   const seized=Math.round(s.wage*.2)
   s.cash-=seized;s.debt-=seized
   alerts.push('Collectors took '+cash(seized)+' from your pay.')
   notes.push(cash(seized)+' of wages went straight to your creditors.')
  }
 }
 s.cash-=s.expenses
 if(s.cash<0){
  const borrowed=-s.cash
  s.loans++;s.debt+=borrowed+45;s.cash=0;s.morale=Math.max(0,s.morale-6)
  alerts.push('Payday loan triggered · $45 fee')
  notes.push('Auto-loan covered '+cash(borrowed)+' plus a $45 fee. −6 morale.')
 }
 if(s.debt>=20000&&start.debt<20000&&s.day<28)alerts.push('At $20k debt, creditors take 20% on payday.')
 if(!s.health)s.end='health'
 else if(!s.morale)s.end='morale'
 else if(s.day===30)s.end=s.strike?'strike':s.sold?'sold':s.coOp?'coop':s.saved?'saved':s.organize?'organize':s.exit?'exit':'survived'
 const delta=Object.keys(names).map(k=>[k,s[k]-start[k]]).filter(([,n])=>n)
 log(action.story+'|'+delta.map(([k,n])=>(n>0?'+':'−')+(k==='cash'||k==='debt'?cash(n):Math.abs(n))+' '+names[k].toLowerCase()).join(' · ')+'|'+action.label+'. Food and transit −$32. '+notes.join(' ')+'|'+alerts.join(' '))
 if(!s.end)s.day++
}
const endings={
 health:['Your body quit first.','The hospital gave you a wristband. Your manager gave your hours to someone who could stand.'],
 morale:['You burned out.','You slept through three alarms. HR sent a termination notice and a link to a mindfulness app.'],
 strike:['The city stopped.','No deliveries. No coffee. No quarterly earnings call. By noon the people who set your wages were asking what you wanted.'],
 sold:['You’re management now.','You finally got a seat at the table. Your first assignment is to take away the chairs on the shop floor.'],
 coop:['You own the front door.','The rent check goes into a building you own together. The succulent has been voted out.'],
 saved:['Nobody got laid off.','The jobs stayed. The yacht went up for sale. The paper called it a bad month for business.'],
 organize:['You built a movement.','The bills still arrive. So do the neighbors, with hot food, legal pads and names for the next vote.'],
 exit:['You got out.','Your calendar is wide open. The rent is still due on schedule.'],
 survived:['You survived the month.','The reward for surviving thirty days of capitalism is another thirty days of capitalism.']
}
return {create,current,advance,endings,names,cash,pad}
})()
