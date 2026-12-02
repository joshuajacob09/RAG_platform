import { handleAnswer } from '../server/groq.js';
export default {fetch: request => handleAnswer(request)};
