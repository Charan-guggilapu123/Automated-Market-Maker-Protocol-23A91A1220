const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("DEX", function() {
    let dex, tokenA, tokenB;
    let owner, addr1, addr2;
    
    beforeEach(async function() {
        // Deploy tokens and DEX before each test
        [owner, addr1, addr2] = await ethers.getSigners();
        
        const MockERC20 = await ethers.getContractFactory("MockERC20");
        tokenA = await MockERC20.deploy("Token A", "TKA");
        tokenB = await MockERC20.deploy("Token B", "TKB");
        
        const DEX = await ethers.getContractFactory("DEX");
        dex = await DEX.deploy(tokenA.address, tokenB.address);
        
        // Approve DEX to spend tokens
        await tokenA.approve(dex.address, ethers.utils.parseEther("1000000"));
        await tokenB.approve(dex.address, ethers.utils.parseEther("1000000"));
    });
    
    describe("Liquidity Management", function() {
        it("should allow initial liquidity provision", async function() {
            const amountA = ethers.utils.parseEther("100");
            const amountB = ethers.utils.parseEther("200");
            
            await dex.addLiquidity(amountA, amountB);
            
            const reserves = await dex.getReserves();
            expect(reserves._reserveA).to.equal(amountA);
            expect(reserves._reserveB).to.equal(amountB);
        });
        
        it("should mint correct LP tokens for first provider", async function() {
            const amountA = ethers.utils.parseEther("100");
            const amountB = ethers.utils.parseEther("200");
            
            await dex.addLiquidity(amountA, amountB);
            
            const liquidity = await dex.liquidity(owner.address);
            const totalLiquidity = await dex.totalLiquidity();
            
            // For first provider: liquidity = sqrt(amountA * amountB)
            // sqrt(100 * 200) = sqrt(20000) ≈ 141.42 ETH
            expect(liquidity).to.be.gt(ethers.utils.parseEther("141"));
            expect(liquidity).to.be.lt(ethers.utils.parseEther("142"));
            expect(totalLiquidity).to.equal(liquidity);
        });
        
        it("should allow subsequent liquidity additions", async function() {
            // First provider
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            // Mint tokens to addr1 and approve
            await tokenA.mint(addr1.address, ethers.utils.parseEther("1000"));
            await tokenB.mint(addr1.address, ethers.utils.parseEther("1000"));
            await tokenA.connect(addr1).approve(dex.address, ethers.utils.parseEther("1000"));
            await tokenB.connect(addr1).approve(dex.address, ethers.utils.parseEther("1000"));
            
            // Second provider
            await dex.connect(addr1).addLiquidity(
                ethers.utils.parseEther("50"),
                ethers.utils.parseEther("100")
            );
            
            const totalLiquidity = await dex.totalLiquidity();
            expect(totalLiquidity).to.be.gt(ethers.utils.parseEther("141"));
        });
        
        it("should maintain price ratio on liquidity addition", async function() {
            // Add initial liquidity: 100 A : 200 B (ratio 1:2)
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const priceInitial = await dex.getPrice();
            
            // Add more liquidity at same ratio
            await dex.addLiquidity(
                ethers.utils.parseEther("50"),
                ethers.utils.parseEther("100")
            );
            
            const priceFinal = await dex.getPrice();
            
            // Price should remain the same
            expect(priceFinal).to.equal(priceInitial);
        });
        
        it("should allow partial liquidity removal", async function() {
            // Add liquidity
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const liquidityBefore = await dex.liquidity(owner.address);
            const halfLiquidity = liquidityBefore.div(2);
            
            // Remove half
            await dex.removeLiquidity(halfLiquidity);
            
            const liquidityAfter = await dex.liquidity(owner.address);
            expect(liquidityAfter).to.be.closeTo(halfLiquidity, ethers.utils.parseEther("0.01"));
        });
        
        it("should return correct token amounts on liquidity removal", async function() {
            const amountA = ethers.utils.parseEther("100");
            const amountB = ethers.utils.parseEther("200");
            
            // Add liquidity
            await dex.addLiquidity(amountA, amountB);
            
            const liquidityAmount = await dex.liquidity(owner.address);
            const balanceABefore = await tokenA.balanceOf(owner.address);
            const balanceBBefore = await tokenB.balanceOf(owner.address);
            
            // Remove all liquidity
            await dex.removeLiquidity(liquidityAmount);
            
            const balanceAAfter = await tokenA.balanceOf(owner.address);
            const balanceBAfter = await tokenB.balanceOf(owner.address);
            
            // Should get back approximately what was put in
            expect(balanceAAfter.sub(balanceABefore)).to.equal(amountA);
            expect(balanceBAfter.sub(balanceBBefore)).to.equal(amountB);
        });
        
        it("should revert on zero liquidity addition", async function() {
            await expect(
                dex.addLiquidity(0, ethers.utils.parseEther("100"))
            ).to.be.revertedWith("Amounts must be greater than 0");
            
            await expect(
                dex.addLiquidity(ethers.utils.parseEther("100"), 0)
            ).to.be.revertedWith("Amounts must be greater than 0");
        });
        
        it("should revert when removing more liquidity than owned", async function() {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const liquidity = await dex.liquidity(owner.address);
            const tooMuch = liquidity.add(ethers.utils.parseEther("1"));
            
            await expect(
                dex.removeLiquidity(tooMuch)
            ).to.be.revertedWith("Insufficient liquidity");
        });
    });
    
    describe("Token Swaps", function() {
        beforeEach(async function() {
            // Add initial liquidity before swap tests
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
        });
        
        it("should swap token A for token B", async function() {
            const amountIn = ethers.utils.parseEther("10");
            const balanceBefore = await tokenB.balanceOf(owner.address);
            
            await dex.swapAForB(amountIn);
            
            const balanceAfter = await tokenB.balanceOf(owner.address);
            expect(balanceAfter).to.be.gt(balanceBefore);
        });
        
        it("should swap token B for token A", async function() {
            const amountIn = ethers.utils.parseEther("20");
            const balanceBefore = await tokenA.balanceOf(owner.address);
            
            await dex.swapBForA(amountIn);
            
            const balanceAfter = await tokenA.balanceOf(owner.address);
            expect(balanceAfter).to.be.gt(balanceBefore);
        });
        
        it("should calculate correct output amount with fee", async function() {
            const amountIn = ethers.utils.parseEther("10");
            const reserves = await dex.getReserves();
            
            const expectedOut = await dex.getAmountOut(amountIn, reserves._reserveA, reserves._reserveB);
            
            const balanceBefore = await tokenB.balanceOf(owner.address);
            await dex.swapAForB(amountIn);
            const balanceAfter = await tokenB.balanceOf(owner.address);
            
            const actualOut = balanceAfter.sub(balanceBefore);
            expect(actualOut).to.equal(expectedOut);
        });
        
        it("should update reserves after swap", async function() {
            const amountIn = ethers.utils.parseEther("10");
            const reservesBefore = await dex.getReserves();
            
            await dex.swapAForB(amountIn);
            
            const reservesAfter = await dex.getReserves();
            
            // Reserve A should increase
            expect(reservesAfter._reserveA).to.be.gt(reservesBefore._reserveA);
            // Reserve B should decrease
            expect(reservesAfter._reserveB).to.be.lt(reservesBefore._reserveB);
        });
        
        it("should increase k after swap due to fees", async function() {
            const reservesBefore = await dex.getReserves();
            const kBefore = reservesBefore._reserveA.mul(reservesBefore._reserveB);
            
            await dex.swapAForB(ethers.utils.parseEther("10"));
            
            const reservesAfter = await dex.getReserves();
            const kAfter = reservesAfter._reserveA.mul(reservesAfter._reserveB);
            
            // k should increase due to 0.3% fee
            expect(kAfter).to.be.gt(kBefore);
        });
        
        it("should revert on zero swap amount", async function() {
            await expect(
                dex.swapAForB(0)
            ).to.be.revertedWith("Amount must be greater than 0");
            
            await expect(
                dex.swapBForA(0)
            ).to.be.revertedWith("Amount must be greater than 0");
        });
        
        it("should handle large swaps with high price impact", async function() {
            // Try to swap a large amount (half the reserve)
            const amountIn = ethers.utils.parseEther("50");
            const balanceBefore = await tokenB.balanceOf(owner.address);
            
            await dex.swapAForB(amountIn);
            
            const balanceAfter = await tokenB.balanceOf(owner.address);
            const amountOut = balanceAfter.sub(balanceBefore);
            
            // Should receive less than proportional due to price impact
            // If linear: 50/100 of reserve = 100 TKB
            // With AMM: should be significantly less
            expect(amountOut).to.be.lt(ethers.utils.parseEther("100"));
            expect(amountOut).to.be.gt(0);
        });
        
        it("should handle multiple consecutive swaps", async function() {
            const kInitial = (await dex.getReserves())._reserveA.mul((await dex.getReserves())._reserveB);
            
            // Multiple swaps
            await dex.swapAForB(ethers.utils.parseEther("5"));
            await dex.swapBForA(ethers.utils.parseEther("10"));
            await dex.swapAForB(ethers.utils.parseEther("3"));
            
            const kFinal = (await dex.getReserves())._reserveA.mul((await dex.getReserves())._reserveB);
            
            // k should have grown from accumulated fees
            expect(kFinal).to.be.gt(kInitial);
        });
    });
    
    describe("Price Calculations", function() {
        it("should return correct initial price", async function() {
            // Add liquidity: 100 A : 200 B
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const price = await dex.getPrice();
            
            // Price of A in terms of B = reserveB / reserveA = 200 / 100 = 2
            // Returned as 2 * 1e18
            expect(price).to.equal(ethers.utils.parseEther("2"));
        });
        
        it("should update price after swaps", async function() {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const priceBefore = await dex.getPrice();
            
            // Swap A for B (increases A reserve, decreases B reserve)
            await dex.swapAForB(ethers.utils.parseEther("10"));
            
            const priceAfter = await dex.getPrice();
            
            // Price should decrease (less B per A)
            expect(priceAfter).to.be.lt(priceBefore);
        });
        
        it("should handle price queries with zero reserves gracefully", async function() {
            // No liquidity added
            await expect(
                dex.getPrice()
            ).to.be.revertedWith("No liquidity");
        });
    });
    
    describe("Fee Distribution", function() {
        it("should accumulate fees for liquidity providers", async function() {
            // Owner adds liquidity
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const liquidityAmount = await dex.liquidity(owner.address);
            
            // Setup addr1 for swapping
            await tokenA.mint(addr1.address, ethers.utils.parseEther("1000"));
            await tokenA.connect(addr1).approve(dex.address, ethers.utils.parseEther("1000"));
            await tokenB.mint(addr1.address, ethers.utils.parseEther("1000"));
            await tokenB.connect(addr1).approve(dex.address, ethers.utils.parseEther("1000"));
            
            // Addr1 makes multiple swaps (generating fees)
            await dex.connect(addr1).swapAForB(ethers.utils.parseEther("10"));
            await dex.connect(addr1).swapBForA(ethers.utils.parseEther("20"));
            await dex.connect(addr1).swapAForB(ethers.utils.parseEther("5"));
            
            // Owner removes all liquidity
            const balanceABefore = await tokenA.balanceOf(owner.address);
            const balanceBBefore = await tokenB.balanceOf(owner.address);
            
            await dex.removeLiquidity(liquidityAmount);
            
            const balanceAAfter = await tokenA.balanceOf(owner.address);
            const balanceBAfter = await tokenB.balanceOf(owner.address);
            
            const amountAReceived = balanceAAfter.sub(balanceABefore);
            const amountBReceived = balanceBAfter.sub(balanceBBefore);
            
            // Check that fees were accumulated (k increased)
            // The total value should have increased, even if individual amounts changed due to price shifts
            const kFinal = amountAReceived.mul(amountBReceived);
            const kInitial = ethers.utils.parseEther("100").mul(ethers.utils.parseEther("200"));
            expect(kFinal).to.be.gt(kInitial);
        });
        
        it("should distribute fees proportionally to LP share", async function() {
            // Owner adds liquidity
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const ownerLiquidity = await dex.liquidity(owner.address);
            
            // Addr1 adds equal liquidity
            await tokenA.mint(addr1.address, ethers.utils.parseEther("1000"));
            await tokenB.mint(addr1.address, ethers.utils.parseEther("1000"));
            await tokenA.connect(addr1).approve(dex.address, ethers.utils.parseEther("1000"));
            await tokenB.connect(addr1).approve(dex.address, ethers.utils.parseEther("1000"));
            
            await dex.connect(addr1).addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const addr1Liquidity = await dex.liquidity(addr1.address);
            
            // Addr2 makes swaps
            await tokenA.mint(addr2.address, ethers.utils.parseEther("1000"));
            await tokenB.mint(addr2.address, ethers.utils.parseEther("1000"));
            await tokenA.connect(addr2).approve(dex.address, ethers.utils.parseEther("1000"));
            await tokenB.connect(addr2).approve(dex.address, ethers.utils.parseEther("1000"));
            
            await dex.connect(addr2).swapAForB(ethers.utils.parseEther("20"));
            
            // Record balances before withdrawal
            const ownerBalanceABefore = await tokenA.balanceOf(owner.address);
            const ownerBalanceBBefore = await tokenB.balanceOf(owner.address);
            const addr1BalanceABefore = await tokenA.balanceOf(addr1.address);
            const addr1BalanceBBefore = await tokenB.balanceOf(addr1.address);
            
            // Both remove liquidity
            await dex.removeLiquidity(ownerLiquidity);
            await dex.connect(addr1).removeLiquidity(addr1Liquidity);
            
            const ownerBalanceA = await tokenA.balanceOf(owner.address);
            const ownerBalanceB = await tokenB.balanceOf(owner.address);
            const addr1BalanceA = await tokenA.balanceOf(addr1.address);
            const addr1BalanceB = await tokenB.balanceOf(addr1.address);
            
            // Calculate what each received
            const ownerReceivedA = ownerBalanceA.sub(ownerBalanceABefore);
            const ownerReceivedB = ownerBalanceB.sub(ownerBalanceBBefore);
            const addr1ReceivedA = addr1BalanceA.sub(addr1BalanceABefore);
            const addr1ReceivedB = addr1BalanceB.sub(addr1BalanceBBefore);
            
            // Both should receive approximately the same amounts since they have equal LP shares
            // Check token A received is similar (within 1%)
            const diffA = ownerReceivedA.sub(addr1ReceivedA).abs();
            const avgA = ownerReceivedA.add(addr1ReceivedA).div(2);
            expect(diffA.mul(100).div(avgA)).to.be.lte(1);
            
            // Check token B received is similar (within 1%)
            const diffB = ownerReceivedB.sub(addr1ReceivedB).abs();
            const avgB = ownerReceivedB.add(addr1ReceivedB).div(2);
            expect(diffB.mul(100).div(avgB)).to.be.lte(1);
        });
    });
    
    describe("Edge Cases", function() {
        it("should handle very small liquidity amounts", async function() {
            const smallAmount = ethers.utils.parseEther("0.001");
            
            await dex.addLiquidity(smallAmount, smallAmount);
            
            const liquidity = await dex.liquidity(owner.address);
            expect(liquidity).to.be.gt(0);
        });
        
        it("should handle very large liquidity amounts", async function() {
            const largeAmount = ethers.utils.parseEther("100000");
            
            await dex.addLiquidity(largeAmount, largeAmount);
            
            const reserves = await dex.getReserves();
            expect(reserves._reserveA).to.equal(largeAmount);
            expect(reserves._reserveB).to.equal(largeAmount);
        });
        
        it("should prevent unauthorized access", async function() {
            // Add liquidity as owner
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const ownerLiquidity = await dex.liquidity(owner.address);
            
            // Addr1 tries to remove owner's liquidity
            await expect(
                dex.connect(addr1).removeLiquidity(ownerLiquidity)
            ).to.be.revertedWith("Insufficient liquidity");
        });
    });
    
    describe("Events", function() {
        it("should emit LiquidityAdded event", async function() {
            const amountA = ethers.utils.parseEther("100");
            const amountB = ethers.utils.parseEther("200");
            
            const tx = await dex.addLiquidity(amountA, amountB);
            const receipt = await tx.wait();
            
            // Find the LiquidityAdded event
            const event = receipt.events?.find(e => e.event === "LiquidityAdded");
            expect(event).to.not.be.undefined;
            expect(event.args.provider).to.equal(owner.address);
            expect(event.args.amountA).to.equal(amountA);
            expect(event.args.amountB).to.equal(amountB);
            expect(event.args.liquidityMinted).to.be.gt(0);
        });
        
        it("should emit LiquidityRemoved event", async function() {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const liquidityAmount = await dex.liquidity(owner.address);
            
            await expect(dex.removeLiquidity(liquidityAmount))
                .to.emit(dex, "LiquidityRemoved");
        });
        
        it("should emit Swap event", async function() {
            await dex.addLiquidity(
                ethers.utils.parseEther("100"),
                ethers.utils.parseEther("200")
            );
            
            const amountIn = ethers.utils.parseEther("10");
            
            const tx = await dex.swapAForB(amountIn);
            const receipt = await tx.wait();
            
            // Find the Swap event
            const event = receipt.events?.find(e => e.event === "Swap");
            expect(event).to.not.be.undefined;
            expect(event.args.trader).to.equal(owner.address);
            expect(event.args.tokenIn).to.equal(tokenA.address);
            expect(event.args.tokenOut).to.equal(tokenB.address);
            expect(event.args.amountIn).to.equal(amountIn);
            expect(event.args.amountOut).to.be.gt(0);
        });
    });
});
