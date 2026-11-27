"""Generate the fictional report shipped with the public demo."""
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor as C
c=canvas.Canvas('public/northline.pdf',pagesize=(600,720),invariant=1)
c.setTitle('Northline Group | Annual Review 2025')
ink='#292637'; teal='#624e99'
def txt(x,y,s,size=11,font='Helvetica',color=ink):
 c.setFillColor(C(color));c.setFont(font,size);c.drawString(x,y,s)
def rule(y):c.setStrokeColor(C('#c7c4cf'));c.line(42,y,558,y)
def page(n,title,sub):
 txt(42,672,'NORTHLINE  /  GROUP',12,'Helvetica-Bold',teal);txt(421,672,'ANNUAL REVIEW 2025',10);rule(652)
 txt(42,588,title,33,'Times-Roman');txt(42,557,sub,11)
 rule(59);txt(42,38,'Northline Group   /   Illustrative financial report',9);txt(524,38,'0'+str(n),10)
page(1,'Segment performance','Operating margin improved across all three business segments.')
txt(42,495,'Operating margin by segment',16,'Helvetica-Bold')
txt(42,467,'Fiscal years ended 31 December. Values shown as percentages.',10)
c.setFillColor(C('#ede9f4'));c.rect(42,392,516,48,fill=1,stroke=0)
txt(274,420,'Operating margin',10,'Helvetica-Bold');txt(46,401,'Business segment',10,'Helvetica-Bold')
txt(280,401,'FY2024',10,'Helvetica-Bold');txt(428,401,'FY2025',10,'Helvetica-Bold')
for i,(name,a,b) in enumerate([('Cloud Services','18.0%','23.5%'),('Industrial Systems','24.0%','26.0%'),('Consumer Products','10.0%','11.5%')]):
 y=365-40*i;txt(46,y,name,13);txt(280,y,a,13);txt(428,y,b,13);rule(y-12)
txt(42,222,'Reporting notes',15,'Helvetica-Bold');txt(42,195,'Operating margin is operating income divided by segment revenue.')
txt(42,171,'Prior-year figures exclude discontinued operations for comparability.')
c.showPage();page(2,'Revenue mix','Cloud Services accounted for the largest share of group revenue.')
txt(42,492,'FY2025 revenue share by segment',16,'Helvetica-Bold')
for i,(name,v) in enumerate([('Cloud Services',48),('Industrial Systems',32),('Consumer Products',20)]):
 y=428-i*77;txt(46,y,name,12);txt(485,y,str(v)+'%',13,'Helvetica-Bold');c.setFillColor(C('#e3dfeb'));c.rect(46,y-22,454,9,fill=1,stroke=0);c.setFillColor(C(teal));c.rect(46,y-22,454*v/50,9,fill=1,stroke=0)
txt(42,175,'Chart note',15,'Helvetica-Bold');txt(42,150,'Shares are based on consolidated external revenue and sum to 100%.')
c.showPage();page(3,'Basis of preparation','Reporting definitions and year-over-year comparability.')
for y,h,lines in [(490,'Comparability',['Prior-year figures exclude discontinued operations for comparability.','No currency restatement was applied to the segment margin table.']),(350,'Revenue recognition',['External revenue excludes intersegment sales.','Revenue is recognized when control of goods or services transfers.'])]:
 txt(42,y,h,17,'Helvetica-Bold')
 for i,line in enumerate(lines):txt(42,y-33-i*24,line)
c.showPage();page(4,'Capital allocation','Relative capital expenditure by segment. Bar lengths use a common scale.')
txt(42,492,'Capital expenditure by segment',16,'Helvetica-Bold')
for i,(name,width) in enumerate([('Cloud Services',186),('Industrial Systems',360),('Consumer Products',114)]):
 y=428-i*77;txt(46,y,name,12);c.setFillColor(C(teal));c.rect(46,y-22,width,10,fill=1,stroke=0)
txt(42,150,'Bars show relative expenditure. Exact amounts are not disclosed.')
c.showPage();c.save()
