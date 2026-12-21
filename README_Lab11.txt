ЛР-11 — обновление интерфейса Grades Manager для отображения событий.

Содержимое архива:
  packages/nextjs/app/page.tsx

Инструкция:
1. Распакуйте архив в корень проекта se2-lab9-app.
2. Подтвердите замену существующего packages/nextjs/app/page.tsx.
3. GradesManager.sol из ЛР-10 менять не нужно: он уже объявляет событие
   GradeSet(address indexed by, address indexed student, uint8 grade)
   и вызывает emit GradeSet(...) внутри setGrade().
4. В методичке на стр. 3 указано GradeUpdated, но это не совпадает с именем
   события в вашем контракте. В обновлённом UI правильно используется GradeSet.
5. Убедитесь, что терминалы yarn chain и yarn start запущены. После замены
   page.tsx Next.js должен автоматически обновить страницу.
6. Для истории создайте минимум три вызова setGrade с разными оценками.

В истории отображаются адрес преподавателя, адрес студента, оценка, время
блока и хеш транзакции. История получает события через useScaffoldEventHistory
с watch: true и blockData: true.
