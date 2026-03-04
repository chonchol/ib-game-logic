import { calculateScore } from "./calculateScore.js";
import dealCard from "./dealCard.js";
import generateDeck, { RANKS } from "./generateDeck.js";
import shuffleCard from "./shuffleCard.js";

const SUIT_RANK = {
    clubs: 1,
    diamonds: 2,
    hearts: 3,
    spades: 4,
    "no trump": 5,
};

export default class Game {
    constructor() {
        this.history = [];
        this.trick = [];
        this.deck = shuffleCard(generateDeck());
        this.hands = dealCard(this.deck);
        this.currentPlayer = 0;
        this.roundNumber = 1;
        this.isPlayPhase = false;
        this.showResultCard = false;
        this.showBiddingCard = false;
        this.roundResults = [];
        // bidding state
        this.bids = [];
        this.biddingTurn = null;
        this.highestBid = null;
        this.passesInRow = 0;
        this.trump = null;
        this.contractLevel = null;
        this.declarer = null; // player who won the bid
    }

    // helper: get partner seat (2 seats away in bridge)
    getPartner(seat) {
        return (seat + 2) % 4;
    }

    // helper: check if two players are teammates
    areTeammates(seat1, seat2) {
        return this.getPartner(seat1) === seat2;
    }

    // helper: get all seats for a team (declarer's team)
    getTeamSeats() {
        if (this.declarer === null) return [];
        return [this.declarer, this.getPartner(this.declarer)];
    }

    reshuffle() {
        this.deck = shuffleCard(generateDeck());
        this.hands = dealCard(this.deck);
        this.trick = [];
        this.history = [];
        this.currentPlayer = 0;
        this.declarer = null;
        this.isPlayPhase = false;
        this.showBiddingCard = false;
        this.bids = [];
        this.highestBid = null;
        this.passesInRow = 0;
        this.trump = null;
        this.contractLevel = null;
    }

    startBidding() {
        this.showBiddingCard = true;
        this.bids = [];
        this.highestBid = null;
        this.passesInRow = 0;
        this.biddingTurn = this.currentPlayer;
        this.trump = null;
        this.contractLevel = null;
    }

    closeBidding() {
        this.showBiddingCard = false;
        this.biddingTurn = null;
        this.isPlayPhase = true;
        if (this.highestBid) {
            this.declarer = this.highestBid.player;
        }
    }

    advanceBiddingTurn() {
        if (this.biddingTurn === null) return;
        this.biddingTurn = (this.biddingTurn + 1) % 4;
    }

    placeBid(level, suit) {
        if (this.biddingTurn === null) return false;
        const suitKey = suit.toLowerCase();
        const bid = {
            player: this.biddingTurn,
            level,
            suit: suitKey,
            suitRank: SUIT_RANK[suitKey],
        };
        if (this.highestBid) {
            if (level < this.highestBid.level) return false;
            if (level === this.highestBid.level && bid.suitRank <= this.highestBid.suitRank) return false;
        }
        this.bids.push(bid);
        this.highestBid = bid;
        this.passesInRow = 0;
        this.advanceBiddingTurn();
        return true;
    }

    passBid() {
        if (this.biddingTurn === null) return;
        this.bids.push({ player: this.biddingTurn, pass: true });
        this.passesInRow += 1;
        const nextPasses = this.passesInRow;
        if (!this.highestBid && nextPasses >= 4) {
            this.closeBidding();
            return;
        }
        if (this.highestBid && nextPasses >= 3) {
            this.trump = this.highestBid.suit;
            this.contractLevel = this.highestBid.level;
            this.currentPlayer = (this.highestBid.player + 1) % 4;
            this.closeBidding();
            return;
        }
        this.advanceBiddingTurn();
    }

    calculateTrickWinner() {
        if (this.trick.length !== 4) return null;
        const leadSuit = this.trick[0].card.suit;
        const rankIndex = (r) => RANKS.indexOf(r);
        let winner = null;
        if (this.trump) {
            const trumpsPlayed = this.trick
                .map((t, i) => ({ ...t, idx: i }))
                .filter((t) => t.card.suit === this.trump);
            if (trumpsPlayed.length > 0) {
                let best = {
                    idx: trumpsPlayed[0].idx,
                    rank: rankIndex(trumpsPlayed[0].card.rank),
                };
                trumpsPlayed.forEach((t) => {
                    const ri = rankIndex(t.card.rank);
                    if (ri < best.rank) best = { idx: t.idx, rank: ri };
                });
                winner = this.trick[best.idx].player;
            }
        }
        if (winner === null) {
            let best = { idx: 0, rank: -1 };
            this.trick.forEach((t, i) => {
                if (t.card.suit === leadSuit) {
                    const ri = rankIndex(t.card.rank);
                    if (ri < best.rank || best.rank === -1) best = { idx: i, rank: ri };
                }
            });
            winner = this.trick[best.idx].player;
        }
        return winner;
    }

    completeTrick() {
        const winner = this.calculateTrickWinner();
        if (winner === null) return;
        this.history.push({ winner, trick: [...this.trick] });
        this.trick = [];
        this.currentPlayer = winner;
        if (this.history.length === 13) {
            const tricksWonByDeclarer =
                this.history.filter(
                    (h) =>
                        h.winner === this.highestBid.player ||
                        h.winner === (this.highestBid.player + 2) % 4
                ).length;
            const tricksRequired = 6 + this.contractLevel;
            const score = {
                roundNumber: this.roundNumber,
                declarer: this.highestBid.player,
                contract: `${this.contractLevel} ${this.trump}`,
                tricksWon: tricksWonByDeclarer,
                score: calculateScore(
                    tricksWonByDeclarer,
                    tricksRequired,
                    this.contractLevel,
                    this.trump
                ),
            };
            this.roundResults.push(score);
            if (this.roundNumber < 9) {
                this.roundNumber++;
                const newDeck = shuffleCard(generateDeck());
                this.deck = newDeck;
                this.hands = dealCard(newDeck);
                this.history = [];
                this.trick = [];
                this.currentPlayer = this.roundNumber % 4;
                this.isPlayPhase = false;
                this.showBiddingCard = true;
                this.bids = [];
                this.highestBid = null;
                this.passesInRow = 0;
                this.biddingTurn = this.roundNumber % 4;
                this.trump = null;
                this.contractLevel = null;
                this.declarer = null;
            } else {
                this.showResultCard = true;
            }
        }
    }

    playCard(player, card) {
        if (!this.isPlayPhase) return false;

        // declarer can play their own card or dummy's card
        // defenders can only play when it's their turn
        if (this.declarer !== null && player === this.declarer) {
            // declarer can play for themselves or their partner (dummy)
            const currentIsDeclarerTeam = this.areTeammates(this.currentPlayer, this.declarer) ||
                this.currentPlayer === this.declarer;
            if (!currentIsDeclarerTeam) return false;
        } else {
            // non-declarer must be the current player
            if (player !== this.currentPlayer) return false;
        }

        const hand = this.hands[player];
        const index = hand.findIndex((c) => c.id === card.id);
        if (index === -1) return false;
        if (this.trick.length > 0) {
            const leadingSuit = this.trick[0].card.suit;
            const hasLeading = hand.some((c) => c.suit === leadingSuit);
            if (hasLeading && card.suit !== leadingSuit) return false;
        }
        hand.splice(index, 1);
        this.trick.push({ player, card });
        this.currentPlayer = (this.currentPlayer + 1) % 4;
        if (this.trick.length === 4) {
            this.completeTrick();
        }
        return true;
    }
}
