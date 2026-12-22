export default function SectionTitle({title,subtitle,action}){return <header className="section-title"><div><h2>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div>{action}</header>}
