// The same ordering is used to select releases during the build and in Analytics.
export function albumRanking(albums,byTime){
  const compare=byTime?(a,b)=>b.ms-a.ms||b.plays-a.plays:(a,b)=>b.plays-a.plays||b.ms-a.ms
  return [...albums].sort((a,b)=>compare(a,b)||a.title.localeCompare(b.title,'en')).slice(0,25)
}
