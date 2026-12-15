const path = require('path');

const express = require('express');
const chatRouter = express.Router();

const fsprom = require('fs').promises;
const fs = require('fs');
/*const jwt = require('jsonwebtoken');
const qrcode = require('qrcode');
const speakeasy = require('speakeasy');

const bcrypt = require('bcrypt');

const sharp = require('sharp');
//console.log(process.env.APP_JWT_SECRET);
//const { authenticate } = require('../config/jwtToken');
const { sendmail } = require('../utils/EmailSend');
const multer = require('multer');
//const upload = path.join(__dirname, '../', 'public', 'uploads');
//const uploads = multer({ dest: upload });
const uploads = multer({ storage: multer.memoryStorage() });*/
const { Connection } = require('../config/db');


chatRouter.post('/', async(req, res) => {
  const loginid=req.session.authorization['user']['sub'];
  const {touserid,message}=req.body;   
  const [rows]=await Connection.query("INSERT INTO `cs_messages`(`type`,`fromuserid`,`touserid`,`message`,`time`) VALUES('message',LEAST(?, ?),GREATEST(?, ?),?,?)",[loginid,touserid,loginid,touserid,message,Date.now()]);
  
 
    (rows.affectedRows) ? res.status(201).json({ status: true, message: "message added Successfully" }) : res.status(400).json({ status: false, message: "Data Not Inserted" });
 
});
/*
SELECT `cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_user_profile`.`bgimage`,`cs_user_profile`.`bio`,`cs_user_subscribers`.`follow` FROM `cs_user_subscribers` LEFT JOIN `cs_user_profile` ON `cs_user_subscribers`.userid=`cs_user_profile`.userid WHERE `cs_user_subscribers`.touserid=2 AND `cs_user_subscribers`.follow='Yes';

EXPLAIN SELECT `cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_user_profile`.`bgimage`,`cs_user_profile`.`bio`,NULL AS follow FROM `cs_register` LEFT JOIN `cs_user_profile` ON `cs_register`.`id`=`cs_user_profile`.`userid` WHERE `cs_register`.username="talkiebie" UNION ALL SELECT `cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_user_profile`.`bgimage`,`cs_user_profile`.`bio`,`cs_user_subscribers`.`follow` FROM `cs_user_subscribers` LEFT JOIN `cs_user_profile` ON `cs_user_subscribers`.userid=`cs_user_profile`.userid WHERE `cs_user_subscribers`.touserid=2 AND `cs_user_subscribers`.follow='Yes';


SELECT `cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_user_profile`.`bgimage`,`cs_user_profile`.`bio`,`cs_user_subscribers`.`follow` FROM `cs_user_subscribers` LEFT JOIN `cs_user_profile` ON `cs_user_subscribers`.userid=`cs_user_profile`.userid WHERE `cs_user_subscribers`.touserid IN (SELECT `id` FROM `cs_register` WHERE `username`="talkiebie") AND `cs_user_subscribers`.follow='Yes';
*/

chatRouter.get('/pf/:string', async (req, res) => {
 const login_id = req.session.authorization['user']['sub'];
  const {string}=req.params;
  
  const [[profileResult], [postresult],[followersresult],[followingresult]] = await Promise.all([
    Connection.query("SELECT `cs_register`.`id`,`cs_register`.`username`,`cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_user_profile`.`bgimage`,`cs_user_profile`.`bio`,`cs_user_subscribers`.`follow`,`cs_user_subscribers`.`conversation` FROM `cs_register` LEFT JOIN `cs_user_profile` ON `cs_register`.`id`= `cs_user_profile`.`userid` LEFT JOIN `cs_user_subscribers` ON (`cs_user_subscribers`.`touserid`=`cs_register`.`id` AND `cs_user_subscribers`.`userid`=?) WHERE `cs_register`.`username`=? ORDER BY `cs_register`.`id` LIMIT 1 ", [login_id,string]),
	
	
    Connection.query("SELECT `cs_post`.`id`,`cs_post`.`userid` as creatorId,`cs_post`.`caption` as text,`cs_post`.`media` as imagestore ,`cs_post`.`post_like` as likes,`cs_post`.`date`,`cs_user_profile`.`display_name` as name,`cs_user_profile`.`image` as avatar,`cs_register`.`username` FROM `cs_post` INNER JOIN `cs_user_profile` ON `cs_post`.`userid`=`cs_user_profile`.`userid` INNER JOIN `cs_register` ON `cs_user_profile`.`userid`=`cs_register`.`id` WHERE `cs_register`.`username`=?", [string]),
	
	
	Connection.query("SELECT `cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_register`.`username` ,`cs_user_subscribers`.`userid` as id,? as loginid FROM `cs_user_subscribers` LEFT JOIN `cs_user_profile` ON `cs_user_subscribers`.userid=`cs_user_profile`.userid LEFT JOIN `cs_register` ON `cs_register`.id=`cs_user_subscribers`.userid  WHERE `cs_user_subscribers`.touserid IN (SELECT `id` FROM `cs_register` WHERE `username`=?) AND `cs_user_subscribers`.follow='Yes'",[login_id,string]),
	
		Connection.query("SELECT `cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_register`.`username` ,`cs_user_subscribers`.`touserid` as id,? as loginid FROM `cs_user_subscribers` LEFT JOIN `cs_user_profile` ON `cs_user_subscribers`.touserid=`cs_user_profile`.userid LEFT JOIN `cs_register` ON `cs_register`.id=`cs_user_subscribers`.touserid  WHERE `cs_user_subscribers`.userid IN (SELECT `id` FROM `cs_register` WHERE `username`=?) AND `cs_user_subscribers`.follow='Yes'",[login_id,string])
]);


//console.log(postsResult);

if(profileResult.length<1){return res.status(400).json({status: false, message: 'Data Not Found!!' });}
//console.log(rows[0].id);

profileResult[0]['isloggeduser']=(profileResult[0].id===login_id) ? true : false;
profileResult[0]['postsResult']=postresult;
profileResult[0]['followersresult']=followersresult;
profileResult[0]['followingresult']=followingresult;

//console.log(profileResult);


  res.status(200).json({ status: true, data: profileResult });


});


chatRouter.post('/friends/follow/:touser/save', async (req, res) => {
 const login_id = req.session.authorization['user']['sub'];
  const {touser}=req.params;
  

        insertSql = "INSERT INTO cs_user_subscribers (userid, touserid, follow,min_userid,max_userid) VALUES (?, ?, 'Yes',LEAST(?, ?), GREATEST(?, ?)) ON DUPLICATE KEY UPDATE `follow` = 'Yes' ";
    
  // console.log( Connection.format(insertSql, [login_id, touser]));
   
		const [rows]=await Connection.query(insertSql,[login_id,touser,login_id,touser,login_id,touser]);
		if(rows.length<1){return res.status(400).json({status: false, message: 'Data Not Inserted!!' });}
		
	const[[followersresult],[followingresult]]=	await Promise.all([
	Connection.query("SELECT `cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_register`.`username` ,`cs_user_subscribers`.`userid` as id,? as loginid FROM `cs_user_subscribers` LEFT JOIN `cs_user_profile` ON `cs_user_subscribers`.userid=`cs_user_profile`.userid LEFT JOIN `cs_register` ON `cs_register`.id=`cs_user_subscribers`.userid  WHERE `cs_user_subscribers`.touserid IN (?) AND `cs_user_subscribers`.follow='Yes'",[login_id,touser]),
	
	Connection.query("SELECT `cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_register`.`username` ,`cs_user_subscribers`.`touserid` as id,? as loginid FROM `cs_user_subscribers` LEFT JOIN `cs_user_profile` ON `cs_user_subscribers`.touserid=`cs_user_profile`.userid LEFT JOIN `cs_register` ON `cs_register`.id=`cs_user_subscribers`.touserid  WHERE `cs_user_subscribers`.userid IN (?) AND `cs_user_subscribers`.follow='Yes'",[login_id,touser])
	
	]);
	//const packet={'loginid':login_id,'toid':touser,room:true}
	
	//backgroundprocess(packet);

  res.status(201).json({ status: true, message: 'Data Successfully Inserted!!',data:[{isfollow:'Yes',followersresult,followingresult}] });

});

chatRouter.post('/friends/unfollow/:touser/save', async (req, res) => {
 const login_id = req.session.authorization['user']['sub'];
  const {touser}=req.params;
  
 
        updateSql = "UPDATE `cs_user_subscribers` SET `follow`=? WHERE `userid`=? AND `touserid`=?";
		//console.log( Connection.format(updateSql, ['No',login_id, touser]));
		const [rows]=await Connection.query(updateSql,['No',login_id,touser]);
		if(rows.length<1){return res.status(400).json({status: false, message: 'Data Not Updated!!' });}
		
			const[[followersresult],[followingresult]]=	await Promise.all([
	Connection.query("SELECT `cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_register`.`username` ,`cs_user_subscribers`.`userid` as id,? as loginid FROM `cs_user_subscribers` LEFT JOIN `cs_user_profile` ON `cs_user_subscribers`.userid=`cs_user_profile`.userid LEFT JOIN `cs_register` ON `cs_register`.id=`cs_user_subscribers`.userid  WHERE `cs_user_subscribers`.touserid IN (?) AND `cs_user_subscribers`.follow='Yes'",[login_id,touser]),
	
	Connection.query("SELECT `cs_user_profile`.`image`,`cs_user_profile`.`display_name` as displayname,`cs_register`.`username` ,`cs_user_subscribers`.`touserid` as id,? as loginid FROM `cs_user_subscribers` LEFT JOIN `cs_user_profile` ON `cs_user_subscribers`.touserid=`cs_user_profile`.userid LEFT JOIN `cs_register` ON `cs_register`.id=`cs_user_subscribers`.touserid  WHERE `cs_user_subscribers`.userid IN (?) AND `cs_user_subscribers`.follow='Yes'",[login_id,touser])
	
	]);

  res.status(201).json({ status: true, message: 'Data Successfully Inserted!!',data:[{isfollow:'No',followersresult,followingresult}] });


});




chatRouter.get('/room/:toid/create', async (req, res) => {
 const login_id = req.session.authorization['user']['sub'];
const {toid}=req.params;

	if(parseInt(toid)===login_id){		
		return res.status(400).json({status:false,message:"userid and loginid can't be same"});
	}
		
		const max_userid=Math.max(login_id,toid);
		const min_userid=Math.min(login_id,toid);
		
	const [[subscribers]]=await Promise.all([
	
	Connection.query("INSERT INTO cs_user_subscribers (`userid`, `touserid`,`conversation`,`min_userid`,`max_userid`) VALUES (?, ?,'pending',LEAST(?, ?), GREATEST(?, ?)) ON DUPLICATE KEY UPDATE `conversation` = 'pending' ",[login_id,toid,login_id, toid, login_id, toid])
		
	])


if(subscribers.affectedRows>0){conversation='pending'}else{conversation='initial'}
	return res.status(200).json({status:true,message:"room created Successfully",data:{conversation}});
});


chatRouter.get('/getroom/:touser', async (req, res) => {
	 const login_id = req.session.authorization['user']['sub'];
	const {touser}=req.params;
	if(parseInt(touser)===login_id){
		
		
		
		return res.status(400).json({status:false,message:"userid and loginid can't be same"});
	}
	const [rows]=await Connection.query("SELECT `id` FROM `cs_room` WHERE `min_userid`=LEAST(?,?) AND `max_userid`=GREATEST(?,?)",[login_id,touser,login_id,touser]);
	
	if(rows.length<1){
		
		
		return res.status(400).json({status:false,message:"Data not found!!"});
	}
	
	return res.status(200).json({status:true, data:{room:rows[0].id}});
	
	
});




chatRouter.get('/:subid/list', async (req, res) => {
	 const login_id = req.session.authorization['user']['sub'];
	const {subid}=req.params;
console.log(subid)
	/*if(parseInt(subid)===login_id){
		
		
		
		return res.status(400).json({status:false,message:"userid and loginid can't be same"});
	}*/
	/*Connection.query("SELECT `type`,`message` FROM `cs_messages` WHERE `fromuserid`=? AND `touserid`=?",[login_id,touser])*/
	
			const[[rows]]=	await Promise.all([
	Connection.query("SELECT `cs_user_subscribers`.`conversation` as chatpermission,`userid`,`touserid` FROM `cs_user_subscribers` WHERE `id`=?",[subid])
	
	
	
	]);
	
	if(rows.length<1){return res.status(400).json({status:false,message:"Data Not Found!!"});}
	
	let list=[];
	

		
		if(rows[0]['chatpermission']==='pending' || rows[0]['chatpermission']=='initial' ){
			
			list=[];
			
		}
		else{
			//list=listmessage
			list=[];
			
		}
		
		
	changestatus=(rows[0]['touserid']===login_id) ? true : false;
	
	

	return res.status(200).json({status:true, data:{rows,changestatus:false,list}});
	
	
});




module.exports = { chatRouter }