import type { HttpFeatureView } from '../../httpFeatureViews'
import HttpGraphqlAnswer from './HttpGraphqlAnswer.vue'
import HttpGraphqlBody from './HttpGraphqlBody.vue'

export const view: HttpFeatureView = { bodies: { graphql: HttpGraphqlBody }, answerBar: HttpGraphqlAnswer }
