const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const crypto = require('crypto')
const pool = require('./db');

const app = express();
const port= process.env.PORT || 3003;

app.use(cors());
app.use(express.json());

async function getUserFromToken(req){
    try{
        const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) return null;
    const token = header.split(' ')[1];
    const result = await pool.query(
        `SELECT users.* FROM sessions
         JOIN users ON users.id = sessions.user_id
         WHERE sessions.token = $1`,
         [token]
    );
    return result.rows[0] || null;
    }catch(error) {
        console.error('Auth lokup failed:',error.message);
        return null;
    } 
} 

app.get('/', async (req, res) => {
    try {
        const result = await pool.query('SELECT NOW()');
        res.status(200).json({message:'GridWatch API running', time:result.rows[0].now });
    } catch (error) {
        res.status(500).json({ error: error.message});
    }
 });

app.post('/api/auth/register', async (req, res) => {
    const { email, password, city, neighborhood, backupSetup } = req.body;
    const backup_setup = req.body.backup_setup || req.body.backupSetup;
    if (!email || !password){
        return res.status(400).json({ error:'Email and password required'});
        }
    try{
        const existing= await pool.query('SELECT id FROM users WHERE email = $1' ,[email]);
        if (existing.rows.length > 0){
            return res.status(400).json({error:'Email already registered'});
        }
        const password_hash = await bcrypt.hash(password, 10);
        const result = await pool.query(
            `INSERT INTO users(email,password_hash,city,neighborhood,backup_setup)
            VALUES($1,$2,$3,$4,$5)
            RETURNING id, email, city, neighborhood, backup_setup, role, created_at`,
            [email,password_hash,city || null, neighborhood || null, backup_setup ||'none']
        );
        res.status(201).json({
            message:'User registered successfully',
            user: result.rows[0]
        });
   }catch(error){
      if(error.code ==='23505') {
        return res.status(409).json({error:'Email already exists'});
      }
      res.status(500).json({error: error.message});
   }
 });
app.post('/api/auth/login',async(req,res) => {
    const{email,password} = req.body;
    if(!email || !password){
        return res.status(401).json({error:'Invalid email or password'});
    }
    try {
        const result = await pool.query('SELECT * FROM users WHERE email=$1',[email]);
        if (result.rows.length === 0){
            return res.status(401).json({error:'Invalid email or password'});
        }
        const user = result.rows[0];
        const valid = await bcrypt.compare(password,user.password_hash);
        if(!valid) {
            return res.status(401).json({error:'Invalid email or password'});
        }
        const token = crypto.randomBytes(32).toString('hex');
        await pool.query('INSERT INTO sessions(token,user_id) VALUES($1,$2)',[token,user.id]);
        res.status(200).json({
            message:'Login successful',
            token:token,
            user:{
                id:user.id,
                email:user.email,
                city:user.city,
                neighborhood:user.neighborhood,
                backup_setup:user.backup_setup,
                role:user.role
            }
        });
        } catch (error) {
            res.status(500).json({error:error.message});
    }  
 });
app.get('/api/profile',async(req,res) =>{
    const user = await getUserFromToken(req);
    if (!user) return res.status(401).json({ error:'Not logged in' });
    res.status(200).json({
        user:{
            id:user.id,
            email:user.email,
            city:user.city,
            neighborhood:user.neighborhood,
            backup_setup:user.backup_setup,
            role:user.role
        }
    });
 });
app.put('/api/profile',async (req,res) => {
    const user = await getUserFromToken(req);
    if (!user) return res.status(401).json({ error:'Not logged in' });
    const{ city, neighborhood, backupSetup } = req.body;
    try{
        const result = await pool.query(
            `UPDATE users
            SET city=$1, neighborhood=$2, backup_setup=$3
            WHERE id =$4
            RETURNING id, email, city,neighborhood, backup_setup, role;`,
            [city, neighborhood, backupSetup, user.id]
        );
        res.status(200).json({
            message:'Profile updated successfully',
            user: result.rows[0]
        });
    }catch (error) {
        res.status(500).json({ error: error.message });
    }
 });
app.post('/api/reports',async(req,res) => {
    const user = await getUserFromToken(req);
    if (!user) return res.status(401).json({ error:'Not logged in' });
    const {area, status, notes} = req.body;
    if(!area || ! status) {
        return res.status(400).json({ error:'Area and status are required.'});
    }
    try {
        const result = await pool.query(
            `INSERT INTO reports(user_id, area, status, notes)
            VALUES($1,$2,$3,$4)
            RETURNING *;`,
            [user.id,area,status, notes || null]
        );
        res.status(201).json({
            message:'Report posted successfully',
            report: result.rows[0]
        });
    } catch (error) {
        res.status(500).json({error: error.message });
    }
 });
app.get('/api/reports', async(req,res) =>{
    const{ area,status,sort }= req.query;
    try{
        let query = `
        SELECT reports.*, users.email,
        (SELECT COUNT(*) FROM votes WHERE votes.report_id = reports.id) AS vote_count
        FROM reports
        JOIN users ON users.id = reports.user_id
        WHERE reports.is_removed = FALSE`;

        const params =[];
        if (area) {params.push(`%${area}%`);
        query += ` AND reports.area ILIKE  $${params.length}`;
    }
    if (status) {
        params.push(status);
        query += ` AND reports.status = $${params.length}`;
    }
    if (sort === 'votes') {
        query += ' ORDER BY vote_count DESC';
    } else {
        query += ' ORDER BY reports.created_at DESC';
    }
    const result = await pool.query(query,params);
    res.status(200).json({ reports: result.rows });
    }catch(error){
        res.status(500).json({error: error.message });
    }
 });
app.post('/api/reports/:id/vote',async(req,res) => {
    const user = await getUserFromToken(req);
    if (!user) return res.status(401).json({ error:'Not logged in'});
    const { id } = req.params;
    try {
        const existing = await pool.query(
            'SELECT id FROM votes WHERE report_id=$1 AND user_id =$2',
            [id,user.id]
        );
        if (existing.rows.length > 0) {
            return res.status(409).json({ error: 'You already confirmed this report'});
        }
        await pool.query(
            'INSERT INTO votes(report_id,user_id) VALUES($1, $2)',
            [id, user.id]
        );
        const count = await pool.query(
            'SELECT COUNT(*) FROM votes WHERE report_id=$1',
            [id]
        );
        res.status(200).json({
            message:'Report confirmed',
            vote_count: Number(count.rows[0].count)
        });
    } catch (error) {
        res.status(500).json({ error:error.message });
    }
 });
app.post('/api/tips',async (req,res) =>{
    const user = await getUserFromToken(req);
    if (!user) return res.status(401).json({ error:'Not logged in'});
    if (user.role != 'admin') return res.status(403).json({error: 'Admin only' });

    const { title,content, category } = req.body;
    if(!title || !content) {
        return res.status(400).json({ error: 'Title and content are required' });
    }
    try {
        const result = await pool.query(
            `INSERT INTO tips(title,content, category)
            VALUES($1, $2, $3)
            RETURNING *;`,
            [title,content,category || 'general']
        );
        res.status(201).json({
            message: 'Tip added successfuly',
            tip:result.rows[0]
    });
    } catch (error) {
        res.status(500).json({error: error.message})
    }
 });
 app.get('/api/tips',async (req,res) => {
    const {category } = req.query;
    try{
        let query = ' SELECT * FROM tips';
        const params = [];
        if (category) {
            params.push(category);
            query += ' WHERE category=$1';
        }
        query += ' ORDER BY id DESC';
        const result = await pool.query(query,params);
        res.status(200).json({ tips: result.rows });   
    } catch(error) {
        res.status(500).json({ error:error.message });
    }
 });
app.put('/api/admin/reports/:id/verify',async (req, res) => {
    const user = await getUserFromToken(req);
    if (!user) return res.status(401).json({ error:'Not logged in' });
    if (user.role !== 'admin') return res.status(403).json({ error:'Admin only' });
    try {
        const result = await pool.query(
            'UPDATE reports SET is_verified=TRUE WHERE id=$1 RETURNING *',
            [req.params.id]
        );
        if (result.rows.length ===0) return res.status(404).json({ error:'Report not found' });
        res.status(200).json({ message: 'Report verified', report: result.rows[0] }); 
    } catch(error) {
        res.status(500).json({error:error.message });
    }
 });
app.put('/api/admin/reports/:id/remove',async (req,res) =>{
    const user = await getUserFromToken(req);
    if(!user) return res.status(401).json({ error:'Not logged in' });
    if(user.role !=='admin') return res.status(403).json({ error: 'Admin only '});
    try {
        const result = await pool.query(
            'UPDATE reports SET is_removed=TRUE WHERE id=$1 RETURNING *;',
            [req.params.id]
        );
        if (result.rows.length === 0) return res.status(404).json({ error:'Report not found'});
        res.status(200).json({
            message:'Report removed',
            report: result.rows[0]
        });
    } catch(error) {
        res.status(500).json({ error: error.message});
    }
 });

app.get('/api/admin/metrics',async(req,res) => {
    const user = await getUserFromToken(req);
    if (!user) return res.status(401).json({ error:'Not logged in'});
    if (user.role !== 'admin') return res.status(403).json({ error:'Admin only'});
    try {
        const totalReports = await pool.query('SELECT COUNT(*) FROM reports WHERE is_removed=FALSE');
        const activeOutages = await pool.query("SELECT COUNT(*) FROM reports WHERE status='Outage' AND is_removed=FALSE");
        const registeredUsers = await pool.query('SELECT COUNT(*) FROM users');
        res.status(200).json({
            total_reports: Number(totalReports.rows[0].count),
            active_outage_areas: Number(activeOutages.rows[0].count),
            registered_users: Number(registeredUsers.rows[0].count)
        });
    } catch (error) {
        res.status(500).json({ error: error.message});
    }
 });


app.listen(port, () => {
    console.log(`Server is running on http://localhost: ${port}`);
    process.on('unhandledRejection', (error) => console.error('Unhandled rejection:',error));
    process.on('uncaughtException', (error) => console.error('Uncaught exception:' ,error));
 });