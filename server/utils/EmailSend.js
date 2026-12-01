const nodemailer = require('nodemailer');


	

const transporter = nodemailer.createTransport({

    host: process.env.SMTP_HOST,
    port: process.env.SMTP_PORT,
    secure: false,
	auth:{
		 user:process.env.SMTP_USER,
		 pass:process.env.SMTP_PASS
		
	}
});


const sendmail = (frommail, tomail, subject, html = '', text = '') => {
	

    /*
    "noreply@gmail.com"
    "r@gmail.com, hello@gmail.com"
    "This is a subject"
    "This is a text message"
    "<h1>Hello test</h1>"
        })*/

    //console.log('email sent');

    try {
        transporter.sendMail({
            from: frommail,
            to: tomail,
            subject: subject,
            text: (text != '') ? "This is a text message" : null,
            html: html
        })


    } catch (err) {

        console.log(err);

    }

    return;
}



module.exports = { sendmail }